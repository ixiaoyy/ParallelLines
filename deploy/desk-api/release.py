"""工作台私有实例交接。外层持 TLS 部署锁，本操作器绝不修改流量标记、账号、主站或任务。"""

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / ".github/scripts")]

import api_host as host
from api_host import ROOT, command, digest, encode, private_file, require, step
from api_profile import ERROR_PREFIX, IMAGE
from deploy_artifacts import checksum, revision
from frontend_images import archive_identity

STATE = ROOT / "state.json"
MAX_ARCHIVE = 512 * 1024 * 1024


def image_contract(config):
    """只验固定入口、非特权角色和默认环境，不接收端口、生产配置及隐式卷。"""
    keys = [entry.partition("=")[0] for entry in config.get("Env", [])]
    require(config.get("Cmd") == host.CMD and config.get("User") == host.USER
            and not config.get("Entrypoint") and not config.get("ExposedPorts")
            and not config.get("Volumes") and not config.get("Healthcheck")
            and set(keys) <= host.BASE_ENV and len(set(keys)) == len(keys), "image_contract")


def sync():
    """同步状态目录，避免中断后丢失停机前像或已确认的版本。"""
    fd = os.open(ROOT, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def atomic(path, data):
    """先同步临时文件，再原子替换同目录回执，禁止覆盖异常路径。"""
    if os.path.lexists(path):
        private_file(path)
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        staged = Path(temp) / "new"
        with staged.open("xb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        staged.replace(path)
    sync()


def immutable(path, data):
    """已登记的同一提交不能换成另一份配方或镜像。"""
    if os.path.lexists(path):
        require(private_file(path) == data, "release_conflict")
    else:
        atomic(path, data)


def runtime():
    """返回专属配置绑定值；错误和工作流输出不得包含原始配置。"""
    data = private_file(host.ENV)
    host.environment(data)
    return digest(data)


def tagged(sha):
    """确认本机是否已有同名提交；已有标签绝不覆盖或按本次加载清理。"""
    return bool(command("docker", "image", "ls", "--quiet", IMAGE + ":" + sha).strip())


def install(args, sender):
    """只加载本次部署用户传送且与 CI 摘要、单一标签和固定配方相符的镜像。"""
    sha, binding = args.revision, runtime()
    require(re.fullmatch(r"/tmp/desk-api-image[.][a-zA-Z0-9]{12}", str(args.archive))
            and re.fullmatch("[0-9a-f]{64}", args.digest), "invalid_transfer")
    path = ROOT / (sha + ".receipt.json")
    with tempfile.TemporaryDirectory(dir=ROOT) as folder:
        archive = Path(folder) / "desk.tar.gz"
        # 只读一次传入文件，后续核对和装载共用同一份 root 私有副本。
        with os.fdopen(os.open(args.archive, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as src:
            info = os.fstat(src.fileno())
            require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_uid == sender
                    and not info.st_mode & 0o077 and 0 < info.st_size <= MAX_ARCHIVE, "unsafe_transfer")
            with archive.open("xb") as output:
                shutil.copyfileobj(src, output, length=1024 * 1024)
        require(archive.stat().st_size == info.st_size and checksum(archive) == args.digest, "transfer_changed")
        identity = archive_identity(archive, sha, image=IMAGE, check_config=image_contract)
        exists = tagged(sha)
        # 加载前先落盘所有权，以便首次准备中断时只撤回本次创建的标签。
        created = json.loads(private_file(path))["created"] if os.path.lexists(path) else not exists
        manifest = encode({"revision": sha, "service": IMAGE, "identity": identity, "created": created,
                           "archive": args.digest, "recipe": digest(host.recipe(sha))})
        immutable(path, manifest)
        if not exists:
            require(created, "prior_image_missing")
            command("docker", "load", "-i", str(archive), timeout=240, quiet=True)
    image = host.check_image(sha, identity)
    immutable(ROOT / (sha + ".compose.json"), host.recipe(sha))
    return {"revision": sha, "image": image, "receipt": digest(manifest), "binding": binding}


def validate(record, *, binding=None):
    """停止旧实例前确认恢复镜像仍可用，配置没有漂移，受控 Compose 配方可展开。"""
    sha = revision(record["revision"])
    require((runtime() if binding is None else binding) == record["binding"], "runtime_settings_changed")
    data = private_file(ROOT / (sha + ".receipt.json"))
    require(digest(data) == record["receipt"], "installed_receipt_changed")
    manifest = json.loads(data)
    recipe = private_file(ROOT / (sha + ".compose.json"))
    require(manifest["revision"] == sha and manifest["service"] == IMAGE
            and digest(recipe) == manifest["recipe"] and recipe == host.recipe(sha), "installed_recipe_changed")
    require(host.check_image(sha, manifest["identity"]) == record["image"], "installed_image_changed")
    command(*host.compose_args(sha), "config", "--quiet", timeout=20, quiet=True)


def read_state():
    """读取当前版、前一版和待完成记录；不能按当前工作树或最新标签猜测在用版本。"""
    if not os.path.lexists(STATE):
        return {"current": None, "previous": None, "pending": None}
    data = json.loads(private_file(STATE))
    require(set(data) == {"current", "previous", "pending"}, "invalid_state")
    return data


def unprepare(state, sha):
    """仅撤去无历史、未接管的本次首装，包括加载或预置中断；账号和目录由专属入口清理。"""
    pending = state["pending"]
    current = state["current"]
    require(not host.active() and state["previous"] is None
            and not (current and pending) and not (pending and pending["active"]), "not_initial_inactive")
    record = current or (pending and pending["target"])
    path = ROOT / (sha + ".receipt.json")
    compose = ROOT / (sha + ".compose.json")
    require(set(ROOT.iterdir()) <= {path, compose, STATE, host.ENV, host.RUN}, "unrelated_release")
    if record:
        require(record["revision"] == sha and digest(private_file(path)) == record["receipt"]
                and runtime() == record["binding"], "unexpected_preparation")
        host.retire([record])
    require(not host.container() and not os.path.lexists(host.SOCKET) and not host.active(), "service_present")
    if not os.path.lexists(path):
        require(not os.path.lexists(STATE) and not os.path.lexists(compose), "unowned_files")
        return
    manifest = json.loads(private_file(path))
    require(manifest["revision"] == sha and manifest["service"] == IMAGE, "foreign_receipt")
    if os.path.lexists(compose):
        require(private_file(compose) == host.recipe(sha), "foreign_recipe")
    if manifest["created"] and tagged(sha):
        host.check_image(sha, manifest["identity"])
        command("docker", "image", "rm", IMAGE + ":" + sha, timeout=60, quiet=True)
    # 先去掉状态，最后才删除授权回执，逐步中断时同一入口仍能继续。
    STATE.unlink(missing_ok=True)
    compose.unlink(missing_ok=True)
    path.unlink()
    sync()


def activate(record, owned, enabled):
    """按原标记只替换工作台，先完全退出再启动，禁止两代并存超出连接上限。"""
    require(host.active() == enabled, "handoff_changed")
    with step("retire"):
        host.retire(owned)
    require(host.active() == enabled, "handoff_changed")
    with step("compose_up"):
        command(*host.compose_args(record["revision"]), "up", "-d", "--no-deps", "--no-build",
                "--pull", "never", host.SERVICE, timeout=90, quiet=True)
    with step("start"):
        host.ready(record)
    require(host.active() == enabled, "handoff_changed")


def restore(state):
    """中断恢复不重启从未退出的健康旧服务；首装没有旧实例时只恢复同版私有待命。"""
    pending = state["pending"]
    before, target = state["current"], pending["target"]
    selected = before or target
    validate(selected)
    if pending["active"]:
        host.before_service_switch(selected)
    require(host.active() == pending["active"], "handoff_changed")
    cid = host.container()
    owned = [before, target]
    if cid and host.inspect_owned(cid, owned) == (selected, "running"):
        host.ready(selected)
        require(host.container() == cid and host.active() == pending["active"], "handoff_changed")
    else:
        activate(selected, owned, pending["active"])
    atomic(STATE, encode({"current": selected, "previous": state["previous"], "pending": None}))


def switch(args, sender, enabled):
    """仅限已审批的动作、版本及上次成功回执；失败不重放业务，不扩大到主站或其他服务。"""
    state = read_state()
    current, pending = state["current"], state["pending"]
    sha, action = args.revision, args.action
    if action == "unprepare":
        unprepare(state, sha)
        return
    if action == "recover":
        require(pending and args.expected == pending["target"]["revision"]
                and sha == (current or pending["target"])["revision"], "recovery_mismatch")
        restore(state)
        return
    require(not pending, "recovery_required")
    if action == "prepare":
        require(not enabled and not current and not state["previous"] and not host.container()
                and not os.path.lexists(host.SOCKET), "prepare_requires_empty_slot")
    else:
        expected = args.expected if action in ("publish", "rollback") else sha
        require(current and current["revision"] == expected, "current_revision_mismatch")
        if action == "stop":
            require(not enabled, "still_active")
            host.retire([current])
            return
        with step("check_previous"):
            validate(current)
        if action == "verify":
            host.ready(current)
            return
        if action == "resume":
            require(not enabled, "still_active")
            cid = host.container()
            if cid and host.inspect_owned(cid, [current])[1] == "running":
                host.ready(current)
            else:
                activate(current, [current], False)
            return
        require(sha != expected, "same_target")
        cid = host.container()
        # 已停止的旧版仍可换版；存在容器时必须先查明归属，不能因故障而覆盖外来实例。
        if cid:
            require(host.inspect_owned(cid, [current])[0] == current, "preimage_missing")
    if action == "rollback":
        target = state["previous"]
        require(target and target["revision"] == sha, "rollback_unavailable")
    else:
        with step("install"):
            target = install(args, sender)
    with step("check_target"):
        validate(target)
        if enabled:
            host.before_service_switch(target)
    state["pending"] = {"target": target, "active": enabled}
    atomic(STATE, encode(state))
    try:
        activate(target, [current] if current else [], enabled)
        atomic(STATE, encode({"current": target, "previous": current, "pending": None}))
    except subprocess.TimeoutExpired:
        # 切换超时不能判断 Docker 已结束，保留原回执等待显式 recover。
        raise host.ContractError("operation_unconfirmed") from None
    except Exception as exc:
        # 写后同步异常时先看真实回执。首装留给未接管撤销入口，不删除其他版本。
        if read_state() == state:
            if current:
                with step("restore"):
                    restore(state)
                raise host.ContractError("previous_restored_" + host.reason(exc)) from None
            host.retire([target])
        raise


def main():
    """日常操作仅持本组件目录锁，首次交接另由调用方协调平台；只输出结果和版本。"""
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="action", required=True)
    for name in ("prepare", "publish", "verify", "stop", "resume", "unprepare", "rollback", "recover"):
        cmd = commands.add_parser(name)
        cmd.add_argument("--revision", required=True, type=revision)
        if name in ("prepare", "publish"):
            cmd.add_argument("--archive", type=Path, required=True)
            cmd.add_argument("--digest", required=True)
        if name in ("publish", "rollback", "recover"):
            cmd.add_argument("--expected", required=True, type=revision)
    args = parser.parse_args()

    import fcntl
    require(os.geteuid() == 0 and sys.flags.isolated and sys.dont_write_bytecode, "isolated_root_required")
    sender = int(os.environ["SUDO_UID"]) if args.action in ("prepare", "publish") else None
    os.umask(0o077)
    os.environ.clear()
    os.environ.update(PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", HOME="/root")
    host.check_root()
    fd = os.open(ROOT, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        host.check_root()
        require(not os.path.lexists(ROOT / "extended-pending.json"), "extended_handoff_pending")
        enabled = host.active()
        with step(args.action):
            switch(args, sender, enabled)
        require(host.active() == enabled, "handoff_changed")
        verb = {"stop": "stopped", "unprepare": "unprepared"}.get(args.action, "verified")
        print(f"{verb}={args.revision} active={int(enabled)}")
    finally:
        os.close(fd)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit(ERROR_PREFIX + host.reason(exc)) from None
