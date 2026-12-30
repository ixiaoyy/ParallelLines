"""既有 7 项工作台专户升级、12 项显式交接及反向恢复。只由受信操作包启动。"""

import argparse
from contextlib import nullcontext
import fcntl
import json
import os
from pathlib import Path
import runpy
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import release
import account
import account_sql as sql
import api_host as host
from api_host import ROOT, EXTENDED, digest, encode, private_file, require, step
from deploy_artifacts import revision
from release_preflight import desk_mode

PENDING = ROOT / "extended-pending.json"
SAVED = ROOT / "extended-before.json"
ROUTES = EXTENDED.parent
MARKS = {EXTENDED: (host.VERSION + "\n").encode()}
MARKS.update({path: (version + "\n").encode() for path, (_, version) in host.PRIVATE_MODULES.items()})
ROUTE_BY_NAME = {"extended": EXTENDED, **{name: path for path, (name, _) in host.PRIVATE_MODULES.items()}}


def connected(marker=EXTENDED):
    """只接受受控路由目录和完整协议标记，拒绝把错误或异常链接当作未接管。"""
    require(ROUTES.resolve(strict=True) == ROUTES, "invalid_route_root")
    account.directory(ROUTES, 0)
    require(private_file(ROUTES / "enabled") == b"v1\n", "routes_inactive")
    if not os.path.lexists(marker):
        return False
    require(private_file(marker) == MARKS[marker], "unknown_desk_route")
    return True


def platform(marker):
    """交接时检查实际入口支持动态路由，且未被旧显式模式覆盖。不输出容器环境。"""
    cid = account.service("api")
    row, = json.loads(host.command("docker", "inspect", "--type", "container", cid))
    config = row["Config"]
    env = dict(item.split("=", 1) for item in config["Env"] if "=" in item)
    require(config["Labels"].get(host.ROUTING) == "marker-v1"
            and config["Labels"].get(host.CONTRACT) == host.VERSION
            and env.get("PROJECT_ROUTES") == "v1" and env.get("WORKSPACE_TRANSPORT") == "socket",
            "platform_not_ready")
    if marker == EXTENDED:
        require("WORKSPACE_EXTENDED_TRANSPORT" not in env, "platform_not_ready")
    else:
        name, version = host.PRIVATE_MODULES[marker]
        require(config["Labels"].get("io.parallellines.desk-" + name) == version, "platform_not_ready")
    for src, dst in ((ROUTES, "/run/parallellines-projects"), (host.RUN, host.profile.RUNTIME)):
        require(any(m["Type"] == "bind" and m["Source"] == str(src)
                    and m["Destination"] == dst and not m["RW"] for m in row["Mounts"]), "missing_mount")


def registered(network):
    """以首装账号回执确认原网段、目录和账号归属，不使用当前业务版本冒充首装版本。"""
    initial = revision(json.loads(private_file(account.RECEIPT))["revision"])
    return account.receipt(initial, network)


def target_state(data):
    """跨协议前像单独保存，不能让普通单版回退误用旧权限。"""
    return {"current": data["target"], "previous": None, "pending": None}


def restore(data):
    """处理首次准备失败、中断或明确撤回；恢复不需要主站在线，不修改已交给其他版本的实例。"""
    before, target = data["before"], data["target"]
    current = before["current"]
    require(not any(connected(path) for path in MARKS)
            and release.read_state() in (before, target_state(data)), "restore_conflict")
    cid, network = sql.database()
    require(registered(network)["marker"] == data["marker"], "account_changed")
    raw = private_file(host.ENV)
    # 中断可能发生在写配置前或写入后。只保存原开关，不保存第二份数据库和缓存凭据。
    old = raw
    if digest(raw) == target["binding"]:
        old = (raw.removesuffix(account.feature_config(data["features"]).encode())
               + account.feature_config(data["original"]).encode())
    require(digest(old) == current["binding"] and digest(raw) in (current["binding"], target["binding"]),
            "configuration_changed")
    # 必须先确认旧镜像、回执及配置前像可恢复，才允许停止候选和撤权。
    release.validate(current, binding=digest(old))
    if not os.path.lexists(PENDING):
        # 明确退版时，预检失败不应阻挡仍在用版本的日常换版和修复。
        release.atomic(PENDING, encode(data))
    host.retire([current, target])
    sql.change_extended(cid, network, data["marker"], data["original"], data["features"], restore=True)
    if raw != old:
        release.atomic(host.ENV, old)
    release.validate(current)
    release.activate(current, [], True)
    release.atomic(release.STATE, encode(before))
    PENDING.unlink()
    release.sync()


def prepare(args, sender, state):
    """先验镜像和原专户，再退出旧进程、按功能增权和启动；此操作绝不切换 12 项流量。"""
    current = state["current"]
    require(current["revision"] == args.expected and args.revision != args.expected
            and not any(connected(path) for path in MARKS), "unexpected_source")
    raw = private_file(host.ENV)
    require(not set(host.SWITCHES[1:]) <= host.environment(raw).keys(), "already_extended")
    release.validate(current)
    cid, network = sql.database()
    registration = registered(network)
    original, features = account.verify(cid, network, account.service("redis"), registration["revision"])
    new = raw.removesuffix(account.feature_config(original).encode()) + account.feature_config(features).encode()
    host.environment(new)
    target = release.install(args, sender)
    release.validate(target)
    require(host.service_contract(target) == host.VERSION, "wrong_contract")
    target["binding"] = digest(new)
    data = {"before": state, "target": target, "original": original, "features": features,
            "marker": registration["marker"]}
    # 未决记录在停服前持久化。失败或断电只需要两个版本号，不存第二份凭据。
    release.atomic(PENDING, encode(data))
    try:
        host.retire([current])
        sql.change_extended(cid, network, data["marker"], original, features, restore=False)
        release.atomic(host.ENV, new)
        release.validate(target)
        release.activate(target, [], True)
        release.atomic(release.STATE, encode(target_state(data)))
        release.atomic(SAVED, encode(data))
    except subprocess.TimeoutExpired:
        # 守护进程超时不代表停止或装载已经结束，保留未决记录，禁止立刻启动另一代。
        raise host.ContractError("extended_operation_unconfirmed") from None
    except Exception:
        with step("restore"):
            restore(data)
        raise
    PENDING.unlink()
    release.sync()


def route(current, marker, enable):
    """交接用原子标记；交还只要求平台可接手，不依赖故障工作台的健康。"""
    previous = connected(marker)
    platform(marker)
    if enable:
        release.validate(current)
        require(host.service_contract(current, connecting=marker) == host.VERSION, "wrong_contract")
        if marker == EXTENDED:
            cid, network = sql.database()
            declared, active = account.verify(cid, network, account.service("redis"), registered(network)["revision"])
            # 旧五键配置只在未声明的功能确实关闭时兼容，不能遗漏已启用功能所需的权限。
            require(all(declared.get(key, False) == value for key, value in active.items()), "extended_not_prepared")
        host.ready(current)
        if not previous:
            release.atomic(marker, MARKS[marker])
    elif previous:
        marker.unlink()
    fd = os.open(ROUTES, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)
    require(connected(marker) == enable, "route_changed")


def operate(args, sender):
    """只处理当前已接管的独立 API；版本漂移或普通换版未决时拒绝交接。"""
    host.check_root()
    require(desk_mode() == "socket" and host.active(), "desk_inactive")
    state = release.read_state()
    current = state["current"]
    if args.action in ("restore-cache", "ensure-cache"):
        # 沿用首切身份，校验在用配置和专户。主站或目录下线不应妨碍仅恢复缓存 ACL。
        ensure = args.action == "ensure-cache"
        if ensure:
            require(current and not state["pending"] and not os.path.lexists(PENDING), "service_pending")
        handoff = json.loads(private_file(account.HOME / "desk-handoff.json"))
        require(args.revision == handoff["platform"] and args.expected == handoff["previous"],
                "different_account")
        cid, network = sql.database()
        cache = account.service("redis")
        if ensure and account.cache_exists(cache):
            # 开机不干预未决交接。已存在的账号只比对原权限，不能覆盖同名或漂移账号。
            try:
                account.check_cache(cache, account.receipt(args.revision, network)["cache"])
            except sql.Stop as exc:
                if str(exc) == "cache_drift":
                    require(False, "cache_drift")
                raise
            print("desk_cache=present")
            return
        account.verify(cid, network, cache, args.revision, restore=True)
        print("desk_cache=restored" if ensure else f"desk_cache_restored account={args.revision}")
        return
    require(current and not state["pending"], "service_pending")
    pending = os.path.lexists(PENDING)
    marker = ROUTE_BY_NAME[args.action.split("-", 1)[1]]
    if args.action == "restore-extended":
        data = json.loads(private_file(PENDING if pending else SAVED))
        require(args.expected == data["target"]["revision"]
                and args.revision == data["before"]["current"]["revision"], "wrong_restore_version")
        if not pending:
            require(not any(connected(path) for path in MARKS)
                    and state == target_state(data), "not_prepared_version")
        restore(data)
    else:
        require(not pending, "extended_handoff_pending")
        if args.action == "prepare-extended":
            prepare(args, sender, state)
        else:
            require(args.revision == args.expected == current["revision"], "wrong_active_version")
            route(current, marker, args.action.startswith("connect-"))
    require(release.read_state()["current"]["revision"] == args.revision, "active_revision_changed")
    print(f"verified={args.revision} action={args.action} connected={int(connected(marker))}")


def main():
    """只有明确交接操作协调平台锁和工作台锁；普通发布不进入此入口。"""
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("prepare-extended", "connect-extended",
                                          "disconnect-extended", "restore-extended", "connect-ai", "disconnect-ai",
                                          "connect-reader", "disconnect-reader", "restore-cache", "ensure-cache"))
    parser.add_argument("--revision", required=True, type=revision)
    parser.add_argument("--expected", required=True, type=revision)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--digest")
    args = parser.parse_args()
    require(os.geteuid() == 0 and sys.flags.isolated and sys.dont_write_bytecode
            and Path.cwd() == account.HOME.parent, "isolated_root_required")
    sender = int(os.environ["SUDO_UID"]) if args.action == "prepare-extended" else None
    os.umask(0o077)
    os.environ.clear()
    os.environ.update(PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", HOME="/root")
    coordination = nullcontext()
    if args.action not in ("restore-cache", "ensure-cache"):
        lock = runpy.run_path(str(HERE.parent / "nginx/run-deploy-with-tls-lock.py"))
        coordination = lock["existing_tls_lock"](lock["LOCK_FILE"])
    with coordination:
        host.check_root()
        fd = os.open(ROOT, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            with step(args.action.replace("-", "_")):
                operate(args, sender)
        finally:
            os.close(fd)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit(host.profile.ERROR_PREFIX + host.reason(exc)) from None
