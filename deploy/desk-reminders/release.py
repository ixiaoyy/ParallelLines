"""工作台提醒独立换版和恢复。只有首次预置和归属交接需要协同平台。"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import sys
import tempfile
import time

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / ".github/scripts")]

from deploy_artifacts import checksum, revision
from frontend_images import DESK_REMINDERS, archive_identity, verify_loaded
from owner_control import (
    BASE_ENV, COMMAND, CONTROL, ENV, ROOT, ContractError, atomic, check_instance, command, confirm,
    container, environment, owner, platform, read_file, reason, require, step, transfer, validate_root,
)

STATE = ROOT / "state.json"
OPS = ("prepare", "publish", "rollback", "recover", "verify", "pause", "resume", "return-platform", "unprepare")


def digest(data):
    """只将配置摘要保存在宿主私有回执，不导出配置内容。"""
    return hashlib.sha256(data).hexdigest()


def encode(value):
    """对本地回执采用确定编码。"""
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode("ascii")


def image_contract(config):
    """只接受固定非特权角色、无默认业务配置、无开放端口的单进程镜像。"""
    keys = [entry.partition("=")[0] for entry in config.get("Env", [])]
    require(config.get("Cmd") == COMMAND and config.get("User") == "10001:10001"
            and not config.get("Entrypoint") and not config.get("ExposedPorts")
            and not config.get("Volumes") and not config.get("Healthcheck")
            and set(keys) <= BASE_ENV and len(set(keys)) == len(keys), "image_contract")


def state():
    """只从固定路径读回执。中断状态不得被其他操作当成一次空白首装。"""
    if not os.path.lexists(STATE):
        return {"current": None, "previous": None, "pending": None}
    data = json.loads(read_file(STATE))
    require(set(data) == {"current", "previous", "pending"}
            and (data["current"] or data["pending"]), "invalid_worker_receipt")
    return data


def preserve(path, payload):
    """安装后同名版本文件不可变，重试只能复用完全一致的回执和配方。"""
    if os.path.lexists(path):
        require(read_file(path) == payload, "immutable_release_conflict")
    else:
        atomic(path, payload)


def compose(sha):
    """只允许本版配方和受限专用环境。进程不继承调用方的同名开关。"""
    return ["env", "REMINDER_REVISION=" + revision(sha),
            "docker", "compose", "--project-name", DESK_REMINDERS, "--env-file", "/dev/null",
            "-f", str(ROOT / (revision(sha) + ".compose.yml"))]


def validate(item):
    """在停旧之前核实可恢复的镜像、配方、运行环境和最初交付回执。"""
    sha = revision(item["revision"])
    raw = read_file(ROOT / (sha + ".json"))
    manifest = json.loads(raw)
    spec = read_file(ROOT / (sha + ".compose.yml"))
    require(manifest["service"] == DESK_REMINDERS and manifest["revision"] == sha
            and item["receipt"] == digest(raw) and digest(spec) == manifest["compose_sha256"]
            and item["environment"] == digest(read_file(ENV)), "worker_recipe_drift")
    identity = manifest["identity"]
    loaded = verify_loaded(sha, identity["image_config_digest"], identity, image=DESK_REMINDERS)
    require(loaded["native_image_id"] == item["image"], "worker_image_drift")
    command(*compose(sha), "config", "--quiet", seconds=25)


def tagged(sha):
    """已有提交标签不可覆盖或当成本次新建项清理。"""
    return bool(command("docker", "image", "ls", "--quiet", DESK_REMINDERS + ":" + sha).strip())


def install(args, sender):
    """仅装入受信传输和固定镜像，保留原始配方供下次独立恢复。"""
    sha = args.revision
    environment()
    settings = digest(read_file(ENV))
    spec = (HERE / "compose.yml").read_bytes()
    require(re.fullmatch(r"/tmp/reminders-image[.][a-zA-Z0-9]{12}", str(args.archive))
            and re.fullmatch("[0-9a-f]{64}", args.digest), "invalid_transfer")
    path = ROOT / (sha + ".json")
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        archive = Path(tmp) / "image.tar.gz"
        with os.fdopen(os.open(args.archive, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as src:
            info = os.fstat(src.fileno())
            require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_uid == sender
                    and not info.st_mode & 0o077 and 0 < info.st_size <= 512 * 1024**2, "invalid_worker_archive")
            with archive.open("xb") as output:
                shutil.copyfileobj(src, output, length=1024 * 1024)
        require(archive.stat().st_size == info.st_size and checksum(archive) == args.digest, "transfer_changed")
        identity = archive_identity(archive, sha, image=DESK_REMINDERS, check_config=image_contract)
        # 先记录标签是否为本次新建，避免中途失败误删原有恢复镜像。
        exists = tagged(sha)
        created = json.loads(read_file(path))["created"] if os.path.lexists(path) else not exists
        manifest = encode({"revision": sha, "service": DESK_REMINDERS, "identity": identity,
                           "created": created, "archive": args.digest, "compose_sha256": digest(spec)})
        preserve(path, manifest)
        if not exists:
            require(created, "prior_image_missing")
            command("docker", "load", "-i", str(archive), seconds=240)
    loaded = verify_loaded(sha, identity["image_config_digest"], identity, image=DESK_REMINDERS)
    preserve(ROOT / (sha + ".compose.yml"), spec)
    return {"revision": sha, "receipt": digest(manifest), "environment": settings,
            "image": loaded["native_image_id"]}


def failed_start(target):
    """在本次实例退出现场就地识别固定错误类别，绝不输出日志、环境或任务信息。"""
    import subprocess

    try:
        cid = container()
        if not cid:
            return "instance_gone"
        status = check_instance(cid, [target])
        data = subprocess.run(["docker", "logs", "--tail", "8", cid], stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT, timeout=10, check=True).stdout.splitlines()
        allowed = ("ValidationError", "OperationalError", "ProgrammingError", "TimeoutError",
                   "RuntimeError", "ValueError", "OSError", "PermissionError", "FileNotFoundError",
                   "reminder_settings_invalid", "reminder_smtp_invalid", "reminder_vapid_invalid",
                   "reminder_pool_invalid", "reminder_identity_invalid", "ModuleNotFoundError",
                   "ImportError", "AttributeError", "NameError", "KeyError", "TypeError")
        for line in data:
            match = re.fullmatch(rb"reminder_db=((connect|identity|jobs|email|push)_([0-9]{1,4}))", line)
            if match:
                return "db_" + match[1].decode("ascii")
        for code in allowed:
            if ("desk_reminders_stopped reason=" + code).encode() in data:
                return code
        if any(b"ModuleNotFoundError:" in line for line in data):
            return "module_missing"
        info, = json.loads(command("docker", "inspect", "--type", "container", cid))
        if info["State"].get("OOMKilled"):
            return "oom"
        if status in ("created", "running", "exited", "dead", "removing", "paused", "restarting", "exiting"):
            return status + "_" + str(int(info["State"]["ExitCode"]))
    except Exception:
        return "inspection_unavailable"
    return "unknown_state"


def retire(versions, required_owner):
    """只移除已登记且不拥有投递权的实例；等待停止，不强杀或清理其他服务。"""
    cid = container()
    if cid is None:
        return
    require(owner() == required_owner and required_owner != "reminders", "pause_required")
    # Compose 退出后运行状态可能仍在刷新；只等待原实例，不另启、不强制删除。
    deadline = time.monotonic() + 145
    requested = False
    while True:
        if container() is None:
            return
        require(container() == cid and owner() == required_owner, "retiring_worker_changed")
        status = check_instance(cid, versions)
        if status in ("exited", "created"):
            break
        require(time.monotonic() < deadline and status in ("running", "restarting", "exiting", "removing"), "worker_stop_unconfirmed")
        if not requested and status in ("running", "restarting"):
            requested = True
            with step("retire"):
                command("docker", "stop", "--timeout", "-1", cid, seconds=110)
        time.sleep(1)
    command("docker", "rm", cid)
    require(container() is None, "worker_still_present")


def unprepare(data, sha):
    """只撤销本次首装；必须从未交接或已确认交还平台。保留专有环境和控制目录供账号清理。"""
    pending, current = data["pending"], data["current"]
    require(owner() == "platform" and not data["previous"] and not (pending and current)
            and not (pending and pending["owner"] != "platform"), "not_platform_standby")
    record = current or (pending and pending["target"])
    path = ROOT / (sha + ".json")
    compose_path = ROOT / (sha + ".compose.yml")
    require(set(ROOT.iterdir()) <= {path, compose_path, STATE, ENV, CONTROL}, "unrelated_release")
    if record:
        require(record["revision"] == sha and digest(read_file(path)) == record["receipt"]
                and digest(read_file(ENV)) == record["environment"], "unexpected_version")
        retire([record], "platform")
    require(not container() and owner() == "platform", "worker_still_present")
    if not os.path.lexists(path):
        require(not os.path.lexists(STATE) and not os.path.lexists(compose_path), "unowned_files")
        return
    manifest = json.loads(read_file(path))
    require(manifest["revision"] == sha and manifest["service"] == DESK_REMINDERS, "foreign_receipt")
    if os.path.lexists(compose_path):
        require(digest(read_file(compose_path)) == manifest["compose_sha256"], "foreign_recipe")
    if manifest["created"] and tagged(sha):
        identity = manifest["identity"]
        verify_loaded(sha, identity["image_config_digest"], identity, image=DESK_REMINDERS)
        command("docker", "image", "rm", DESK_REMINDERS + ":" + sha, seconds=60)
    STATE.unlink(missing_ok=True)
    compose_path.unlink(missing_ok=True)
    path.unlink()
    fd = os.open(ROOT, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def activate(target, versions, expected):
    """升级和恢复均只允许待命态，不能把版本切换当作恢复投递。"""
    require(owner() == expected and expected != "reminders", "handoff_changed")
    # 首装先等待专属实例待命。只有原 worker 已切到受控模式才允许转移所有权。
    if expected == "platform":
        platform(managed=False)
    retire(versions, expected)
    require(owner() == expected and digest(read_file(ENV)) == target["environment"],
            "handoff_changed")
    with step("start"):
        command(*compose(target["revision"]), "up", "-d", "--no-deps",
                "--no-build", "--pull", "never", "desk-reminders", seconds=90)
    # Docker 已配置本版本心跳探针；冷启动前不再并发执行第二套 Python 导入。
    with step("startup_health"):
        deadline = time.monotonic() + 85
        cid = container()
        require(cid and check_instance(cid, [target]) == "running", "not_running")
        while True:
            status = command("docker", "inspect", "--format", "{{.State.Status}} {{.State.Health.Status}}",
                             cid).strip()
            if status == b"running healthy":
                break
            require(status == b"running starting" and time.monotonic() < deadline, "no_heartbeat")
            time.sleep(2)
    with step("heartbeat"):
        confirm(target, managed=False if expected == "platform" else None)
    require(owner() == expected, "handoff_changed")


def recover(data):
    """重启上次已确认的版本；首次预置中断没有前版时，仅恢复同一待命候选。"""
    pending, previous = data["pending"], data["current"]
    target = previous or pending["target"]
    validate(target)
    activate(target, [previous, pending["target"]], pending["owner"])
    atomic(STATE, encode({"current": target, "previous": data["previous"], "pending": None}))


def operate(args, sender):
    """校对版本前像和单一归属；暂停可以在健康检查故障后先阻断新的投递。"""
    data, prior = state(), owner()
    current, pending = data["current"], data["pending"]
    if args.action == "unprepare":
        unprepare(data, args.revision)
        return
    if args.action == "recover":
        if not pending:
            # 意外退出后只重启已登记的同一版，必须留在暂停态核查在途结果。
            require(prior == "paused" and current
                    and current["revision"] == args.expected == args.revision, "recover_requires_pause")
            cid = container()
            require(not cid or check_instance(cid, [current]) in ("exited", "created"),
                    "worker_still_running")
            data["pending"] = {"target": current, "owner": prior}
            atomic(STATE, encode(data))
            recover(data)
            return
        require(pending and args.expected == pending["target"]["revision"]
                and args.revision == (current or pending["target"])["revision"],
                "recovery_revision_drift")
        recover(data)
        return
    require(not pending, "pending_worker_recovery")
    if args.action in ("verify", "pause", "resume", "return-platform"):
        require(current and current["revision"] == args.revision, "unknown_ownership_revision")
        if args.action != "pause":
            validate(current)
        if args.action == "verify":
            confirm(current)
        else:
            transfer(current, args.action)
        return

    if args.action == "prepare":
        require(not current and not container() and prior == "platform", "preparation_not_empty")
        with step("install"):
            target = install(args, sender)
    else:
        require(current and current["revision"] == args.expected and prior == "paused"
                and args.revision != args.expected, "pause_or_revision_required")
        validate(current)
        # 暂停态的旧实例可能已经退出。新实例仍须取得本代排空回执，换版不直接恢复投递。
        if args.action == "publish":
            confirm(current)
        if args.action == "rollback":
            target = data["previous"]
            require(target and target["revision"] == args.revision, "previous_worker_missing")
        else:
            with step("install"):
                target = install(args, sender)
    with step("target"):
        validate(target)
    data["pending"] = {"target": target, "owner": prior}
    atomic(STATE, encode(data))
    try:
        activate(target, [current] if current else [], prior)
        atomic(STATE, encode({"current": target, "previous": current, "pending": None}))
    except Exception as exc:
        if state() == data:
            if current:
                with step("restore"):
                    recover(data)
                raise ContractError("previous_restored_" + reason(exc)) from None
            print("reminders_release_failed:" + reason(exc), file=sys.stderr, flush=True)
            print("reminders_release_failed:standby_" + failed_start(target), file=sys.stderr, flush=True)
            retire([target], prior)
        raise


def main():
    """操作器只接受明确动作和版本；只锁本服务目录，不执行用户命令。"""
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="action", required=True)
    for name in OPS:
        sub = commands.add_parser(name)
        sub.add_argument("--revision", required=True, type=revision)
        if name in ("publish", "rollback", "recover"):
            sub.add_argument("--expected", required=True, type=revision)
        if name in ("prepare", "publish"):
            sub.add_argument("--archive", type=Path, required=True)
            sub.add_argument("--digest", required=True)
    args = parser.parse_args()
    import fcntl
    sender = int(os.environ["SUDO_UID"]) if args.action in ("prepare", "publish") else None
    require(sys.flags.isolated and sys.dont_write_bytecode and os.geteuid() == 0,
            "isolated_root_required")
    os.umask(0o077)
    os.environ.clear()
    os.environ.update(PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", HOME="/root")
    validate_root()
    # 两个派发入口必须竞争同一把目录锁，覆盖本服务换版、恢复及调度权切换。
    fd = os.open(ROOT, os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        validate_root()
        with step(args.action):
            operate(args, sender)
        print(f"revision={args.revision} owner={owner()} action={args.action}")
    finally:
        os.close(fd)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit("reminders_release_failed:" + reason(exc)) from None
