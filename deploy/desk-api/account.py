"""工作台专属账号和私有配置。在平台交接锁内调用，不能由该入口替换服务。"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import stat
import sys
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
import account_sql as sql
from account_sql import Stop, database, docker, mysql, require

sys.path.insert(0, str(sql.REPO / ".github/scripts"))
from deploy_artifacts import read_release_state, running_release_containers

HOME = Path("/opt/parallellines/.deployment")
ROOT = HOME / "desk-api"
RUN = ROOT / "run"
ENV = ROOT / "runtime.env"
RECEIPT = HOME / "desk-account.json"
KEYS = "~parallellines:workspace:hot_list:v1:*"
COMMANDS = ("+get", "+set", "+acl|whoami")
ACTIONS = ("provision", "verify", "cleanup", "restore-cache")


def service(name):
    """按主站项目、服务名和健康状态锁定单个容器；不接收外部容器名。"""
    if name == "api":
        # 账号准备沿用发布回执和交接前像，不能误选相同服务名的临时容器。
        record = read_release_state(HOME.parent)["backend"]
        require(record is not None, "missing_api_receipt")
        cid = record["containers"]["api"]
        require(running_release_containers().get("api") == cid, "api_receipt_drift")
        status = docker("inspect", "--type", "container", "--format",
                        "{{.Id}} {{.State.Status}} {{.State.Health.Status}}", cid)
        require(status == cid + " running healthy", "api_not_healthy")
        return cid
    cid = docker("ps", "-q", "--no-trunc", "--filter", "label=com.docker.compose.project=parallellines",
                 "--filter", "label=com.docker.compose.service=" + name, "--filter", "health=healthy")
    require(re.fullmatch("[0-9a-f]{64}", cid), "missing_" + name)
    return cid


def policies():
    """只取常驻主站的功能开关和原会话有效期，保持四键前像的字段顺序。"""
    result = docker("exec", service("api"), "python", "-B", "-c",
                    "from app.core.config import get_settings; s=get_settings(); "
                    "print(str(s.workspace_todo_cloud_enabled).lower(), s.refresh_token_days, "
                    "str(getattr(s, 'workspace_mini_share_enabled', False)).lower(), "
                    "str(getattr(s, 'workspace_research_enabled', False)).lower())")
    require(re.fullmatch(r"(true|false) [1-9][0-9]* (true|false) (true|false)", result),
            "unknown_policy")
    enabled, days, sharing, research = result.split()
    base = "WORKSPACE_TODO_CLOUD_ENABLED=" + enabled + "\nREFRESH_TOKEN_DAYS=" + days + "\n"
    return base, sharing == "true", research == "true"


def feature_config(features):
    """按固定顺序序列化声明过的扩展开关，区分未声明与显式关闭，兼容原四键和五键版本。"""
    require(set(features) <= {"mini_share_enabled", "research_enabled"}
            and all(type(enabled) is bool for enabled in features.values()), "invalid_desk_features")
    return "".join(
        f"WORKSPACE_{name.upper()}={str(features[name]).lower()}\n"
        for name in ("mini_share_enabled", "research_enabled") if name in features
    )


def redis(cid, *args, last=None):
    """只操作工作台 ACL；密码摘要由标准输入传给 Redis，不出现在命令参数、日志或队列。"""
    return json.loads(docker("exec", "-i", cid, "redis-cli", "-3", "--json",
                             *(["-x"] if last else []), "ACL", *args, sql=last))


def cache_exists(cid):
    """只判定同名用户是否存在；不读取存量用户密码或键值。"""
    names = redis(cid, "USERS")
    require(isinstance(names, list), "cache_acl_users")
    return "pl_desk" in names


def check_cache(cid, digest):
    """比对专属密码摘要、键前缀、频道和命令；不做真实热榜读写。"""
    acl = redis(cid, "GETUSER", "pl_desk")
    require(isinstance(acl, dict) and set(acl["flags"]) in ({"on"}, {"on", "sanitize-payload"})
            and acl["passwords"] == [digest] and acl["keys"] == KEYS
            and set(acl["commands"].split()) == {"-@all", *COMMANDS}
            and acl["channels"] == "" and acl["selectors"] == [], "cache_drift")


def create_cache(cid, digest):
    """仅为空槽建立内存 ACL，不触碰默认用户、不改共享配置，也不执行 ACL SAVE。"""
    require(not cache_exists(cid), "cache_exists")
    require(redis(cid, "SETUSER", "pl_desk", "on", "resetchannels", KEYS, *COMMANDS,
                  last="#" + digest) == "OK", "cache_creation")
    check_cache(cid, digest)


def private(path):
    """只读取 root 独占的常规小文件，不能经符号链接或共享硬链接认领文件。"""
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as stream:
        info = os.fstat(stream.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == info.st_gid == 0
                and stat.S_IMODE(info.st_mode) == 0o600 and info.st_nlink == 1
                and 0 < info.st_size <= 8192, "unsafe_file")
        return stream.read(8193)


def write(path, raw):
    """独占创建并同步专属回执或配置，禁止原地覆盖。"""
    with path.open("xb") as stream:
        stream.write(raw)
        stream.flush()
        os.fsync(stream.fileno())
    require(private(path) == raw, "write_failed")
    fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def directory(path, uid):
    """核对私有目录与归属，返回设备、inode 以识别本轮目录替换。"""
    info = path.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == info.st_gid == uid
            and stat.S_IMODE(info.st_mode) == 0o700, "directory_drift")
    return [info.st_dev, info.st_ino]


def receipt(revision, network):
    """严格绑定原始平台版本、网段、目录和随机标记，不能凭账号同名回收或恢复。"""
    data = json.loads(private(RECEIPT))
    require(data["revision"] == revision and data["network"] == network
            and re.fullmatch("desk-[a-f0-9]{32}", data["marker"])
            and re.fullmatch("[a-f0-9]{64}", data["cache"])
            and directory(ROOT, 0) == data["root"], "unknown_receipt")
    return data


def cache_digest(password):
    """按 Redis ACL 原生格式生成随机口令的摘要，仅在私有回执和 ACL 比对。"""
    return hashlib.sha256(password.encode("ascii")).hexdigest()


def verify(cid, network, cache, revision, *, restore=False):
    """复核数据库、主站策略和专属配置；仅获授权的恢复动作可补缺失的内存 ACL。"""
    data = receipt(revision, network)
    directory(RUN, 10002)
    raw = private(ENV).decode("ascii")
    if restore:
        # 恢复仅在配置已绑定原回执的前提下按旧值还原，不读取、复制或同步平台环境。
        from api_host import digest, environment, private_file

        current = json.loads(private_file(ROOT / "state.json"))["current"]
        bindings = {current["binding"]} if current else set()
        pending = ROOT / "extended-pending.json"
        if os.path.lexists(pending):
            update = json.loads(private_file(pending))
            bindings.update((update["before"]["current"]["binding"], update["target"]["binding"]))
        require(digest(raw.encode("ascii")) in bindings, "configuration_changed")
        values = environment(raw.encode("ascii"))
        policy = ("WORKSPACE_TODO_CLOUD_ENABLED=" + values["WORKSPACE_TODO_CLOUD_ENABLED"] + "\n"
                  + "REFRESH_TOKEN_DAYS=" + values["REFRESH_TOKEN_DAYS"] + "\n")
        sharing = values.get("WORKSPACE_MINI_SHARE_ENABLED") == "true"
        research = values.get("WORKSPACE_RESEARCH_ENABLED") == "true"
    else:
        policy, sharing, research = policies()
    # 老版本没有声明的功能仍由主站处理，不能根据主站开关给旧实例补权。
    # 新配置一旦显式声明开关，必须与主站一致，并严格核对对应的整套授权。
    match = re.fullmatch(
        r"DESK_DATABASE_URL=mysql\+asyncmy://pl_desk:(?:[A-Za-z0-9._~-]|%[0-9A-F]{2})+"
        r"@db:3306/parallellines[?]charset=utf8mb4\nDESK_REDIS_URL=redis://pl_desk:([a-f0-9]{64})"
        r"@redis:6379/0\n" + re.escape(policy)
        + r"(?:WORKSPACE_MINI_SHARE_ENABLED=(true|false)\n)?"
        + r"(?:WORKSPACE_RESEARCH_ENABLED=(true|false)\n)?", raw,
    )
    require(match and cache_digest(match[1]) == data["cache"], "config_drift")
    share_enabled = match[2] == "true"
    research_enabled = match[3] == "true"
    require((match[2] is None or share_enabled == sharing)
            and (match[3] is None or research_enabled == research), "config_drift")
    sql.verify(cid, network, data["marker"], mini_share_enabled=share_enabled,
               research_enabled=research_enabled)
    if restore:
        create_cache(cache, data["cache"])
    else:
        check_cache(cache, data["cache"])
    declared = {name: value == "true" for name, value in (
        ("mini_share_enabled", match[2]), ("research_enabled", match[3]),
    ) if value is not None}
    return declared, {"mini_share_enabled": sharing, "research_enabled": research}


def cleanup(cid, network, cache, revision):
    """只在本轮私有服务已撤且没有残留交付文件时，回收有随机标记的账号和本次空目录。"""
    data = receipt(revision, network)
    require(not docker("ps", "-aq", "--filter", "label=com.docker.compose.project=parallellines-desk-api")
            and set(ROOT.iterdir()) <= {ENV, RUN}, "deployment_present")
    if os.path.lexists(RUN):
        directory(RUN, 10002)
        require(not any(RUN.iterdir()), "socket_present")
    if os.path.lexists(ENV):
        private(ENV)
    exists = cache_exists(cache)
    if exists:
        check_cache(cache, data["cache"])
    sql.cleanup(cid, network, data["marker"])
    if exists:
        check_cache(cache, data["cache"])
        require(redis(cache, "DELUSER", "pl_desk") == 1 and not cache_exists(cache), "cache_remains")
    if RUN.exists():
        RUN.rmdir()
    ENV.unlink(missing_ok=True)
    ROOT.rmdir()
    RECEIPT.unlink()


def provision(cid, network, cache, revision):
    """首次安装：已有对象即停，配置核实前不解锁登录；失败撤回有归属凭据的新建对象。"""
    require(not os.path.lexists(ROOT) and not os.path.lexists(RECEIPT), "existing_slot")
    require(not docker("ps", "-aq", "--filter", "label=com.docker.compose.project=parallellines-desk-api"),
            "deployment_present")
    sql.vacant(cid)
    require(not cache_exists(cache), "cache_exists")
    policy, sharing, research = policies()
    # 空槽安装必须同时写明开启和关闭的开关，不能把未开启的一项误判成旧协议。
    flags = {"mini_share_enabled": sharing, "research_enabled": research}
    policy += feature_config(flags)
    marker = "desk-" + secrets.token_hex(16)
    password = secrets.token_hex(32)
    digest = cache_digest(password)
    ROOT.mkdir(mode=0o700)
    try:
        write(RECEIPT, json.dumps({
            "revision": revision, "network": network, "marker": marker, "cache": digest,
            "root": directory(ROOT, 0),
        }).encode("ascii"))
    except BaseException:
        # 尚未创建账号，不能按文件名删除可能来自其他进程的同名回执。
        ROOT.rmdir()
        raise
    phase = "mysql_create"
    try:
        raw_password = sql.create(cid, network, marker, **flags)
        phase = "mysql_grants"
        sql.verify(cid, network, marker, locked=True, **flags)
        phase = "redis_create"
        create_cache(cache, digest)
        phase = "private_files"
        url = "mysql+asyncmy://pl_desk:" + quote(raw_password, safe="") + "@db:3306/parallellines?charset=utf8mb4"
        raw = "DESK_DATABASE_URL=" + url + "\nDESK_REDIS_URL=redis://pl_desk:" + password + "@redis:6379/0\n"
        write(ENV, (raw + policy).encode("ascii"))
        RUN.mkdir(mode=0o700)
        os.chown(RUN, 10002, 10002)
        phase = "confirm"
        require(sql.owns_user(cid, "pl_desk", network, marker), "changed_user")
        mysql(cid, "ALTER USER " + sql.user(network) + " ACCOUNT UNLOCK")
        verify(cid, network, cache, revision)
    except BaseException as exc:
        reason = str(exc) if isinstance(exc, Stop) else phase
        try:
            cleanup(cid, network, cache, revision)
        except Exception:
            raise Stop(reason + "_cleanup_unconfirmed") from None
        raise Stop(reason + "_restored") from None


def execute(action, revision):
    """只由已持 TLS 排他锁的交接入口调用，异常只公开固定阶段码。"""
    try:
        require(action in ACTIONS and re.fullmatch("[a-f0-9]{40}", revision), "arguments")
        require(os.geteuid() == 0 and HOME.resolve(strict=True) == HOME and Path.cwd() == sql.REPO,
                "invalid_root")
        os.umask(0o077)
        cid, network = database()
        cache = service("redis")
        if action == "provision":
            provision(cid, network, cache, revision)
        elif action == "cleanup":
            cleanup(cid, network, cache, revision)
        else:
            verify(cid, network, cache, revision, restore=action == "restore-cache")
    except Stop:
        raise
    except Exception:
        raise Stop("desk_account_" + action.replace("-", "_") + "_failed") from None


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=ACTIONS)
    parser.add_argument("--revision", required=True)
    args = parser.parse_args()
    try:
        execute(args.action, args.revision)
        print("desk_account_verified action=" + args.action)
    except Stop as exc:
        print("desk_account_failed:" + str(exc), file=sys.stderr)
        raise SystemExit(1) from None
