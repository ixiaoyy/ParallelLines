"""仅在受信主机上预置项目配置和专户，输入输出不传输任何密码。"""

import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import stat
from urllib.parse import quote, urlsplit

import account_sql
from prepare_account import database, docker, mysql
from policy import PROJECTS, REDIS, grants, name_for, rights
from release import BASE, COMMON, FEATURES, ROUTES, Project, persist, private, require

HOME = BASE / "project-apis"
STAGE = HOME / "routes.pending"
OWNER = HOME / "enrollment.json"


def directory(path, uid=0):
    """只在已验证的父目录中创建固定子目录，已存在时绝不重置权限。"""
    require(path.parent.resolve(strict=True) == path.parent, "unsafe_parent")
    if not os.path.lexists(path):
        path.mkdir(mode=0o700)
        if uid:
            os.chown(path, uid, uid)
    info = path.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == info.st_gid == uid
            and stat.S_IMODE(info.st_mode) == 0o700, "directory_conflict")
    return path


def redis_id():
    """按平台服务精确定位已运行的缓存，不依赖其他业务容器。"""
    cid = docker("ps", "-q", "--no-trunc", "--filter", "label=com.docker.compose.project=parallellines",
                 "--filter", "label=com.docker.compose.service=redis", "--filter", "health=healthy")
    require(re.fullmatch("[0-9a-f]{64}", cid), "cache_unavailable")
    return cid


def acl(cache, *args, value=None):
    """密码摘要只走标准输入；不保存共享 Redis 的配置或覆盖已有 ACL。"""
    response = docker("exec", "-i", cache, "redis-cli", "-3", "--json",
                      *(["-x"] if value else []), "ACL", *args, sql=value)
    return json.loads(response)


def cache_user(cache, project, password):
    """强绑定账号名和随机口令哈希。仅当 ACL 确实缺失时创建，支持 Redis 重启后的恢复。"""
    name = name_for(project)
    digest = hashlib.sha256(password.encode("ascii")).hexdigest()
    rules = (*REDIS[project], "+ping", "+acl|whoami")
    if name not in acl(cache, "USERS"):
        require(acl(cache, "SETUSER", name, "on", "resetchannels", *rules, value="#" + digest)
                == "OK", "cache_create")
    actual = acl(cache, "GETUSER", name)
    keys = {v for v in rules if "~" in v}
    commands = {v for v in rules if v.startswith("+")}
    require(isinstance(actual, dict) and actual["passwords"] == [digest] and "on" in actual["flags"]
            and not actual["channels"] and not actual["selectors"]
            and set(actual["keys"].split()) == keys
            and set(actual["commands"].split()) == {"-@all", *commands}, "cache_policy_mismatch")


def env_values(project, active):
    """从已核准的主 API 运行配置中只复制本项目必需项；不继承主站账号、签名或管理凭据。"""
    source = {}
    for item in active["Config"]["Env"]:
        key, _, value = item.partition("=")
        key = key.upper()
        if key in COMMON or key.startswith(FEATURES[project]):
            require(key not in source, "ambiguous_setting")
            source[key] = value
    require(source.get("ENVIRONMENT") == "production", "wrong_environment")
    db = urlsplit(source.pop("DATABASE_URL"))
    cache = urlsplit(source.pop("REDIS_URL"))
    require(db.hostname == "db" and db.path == "/parallellines" and cache.hostname == "redis"
            and cache.path in ("", "/", "/0"), "unexpected_storage")
    source.pop("JWT_SECRET_KEY", None)
    source.pop("UPLOAD_STORAGE_PATH", None)
    source.pop("BACKUP_STORAGE_PATH", None)
    # 投递归工作台提醒，圈子不承接推送私钥；无需下发平台私有存储访问凭据。
    for key in list(source):
        if key.startswith(("UPLOAD_S3_", "WORKSPACE_TODO_VAPID_", "DAILY_READING_AI_")):
            del source[key]
    require(all(v == v.strip() and v.isprintable() for v in source.values()), "unsupported_setting")
    return source


def account_identity(cid, name, network, marker):
    """用户名、来源网段、随机归属及单连接上限同时匹配才认领未完成操作。"""
    total = mysql(cid, f"SELECT COUNT(*) FROM mysql.user WHERE User='{name}'")
    if total == "0":
        return "absent"
    require(total == "1" and account_sql.owns_user(cid, name, network, marker), "existing_account")
    state = mysql(cid, "SELECT max_user_connections,account_locked FROM mysql.user "
                  f"WHERE User='{name}' AND Host='{network}'")
    require(state in ("1\tY", "1\tN"), "account_drift")
    return "locked" if state.endswith("Y") else "open"


def verify_grants(cid, project, network):
    """对照 SHOW GRANTS 的完整固定权限集，包括额外角色、转授权和超出范围的列。"""
    user = name_for(project)
    account = f"'{user}'@'{network}'"
    actual = {}
    routine = False
    for line in mysql(cid, "SHOW GRANTS FOR " + account).splitlines():
        grant, sep, target = line.replace("\x60", "'").partition(" TO ")
        require(sep and target == account, "grant_identity")
        grant = grant.replace("'", "")
        if grant == "GRANT USAGE ON *.*":
            continue
        if grant == "GRANT EXECUTE ON PROCEDURE parallellines.pl_desk_lock":
            require(not routine, "duplicate_routine")
            routine = True
            continue
        match = re.fullmatch(r"GRANT (.+) ON parallellines[.]([a-z_0-9]+)", grant)
        require(match, "unexpected_scope")
        for part in re.split(r",\s*(?=[A-Z])", match[1]):
            op = re.fullmatch(r"(SELECT|INSERT|UPDATE|DELETE)(?:\s*\(([a-z_0-9, ]+)\))?", part)
            entry = actual.setdefault(match[2], {})
            require(op and op[1] not in entry, "unrecognized_grant")
            entry[op[1]] = {col.strip() for col in op[2].split(",")} if op[2] else set()
    require(actual == rights(project) and routine == (project == "wish-star"), "grant_mismatch")


def issue(cid, cache, network, project, marker, active):
    """按已持久化的配置预先绑定随机凭据；中断只续本次，核对全部表列后再解锁。"""
    name = name_for(project)
    require(re.fullmatch(r"pl_[a-z_]+", name) and re.fullmatch(r"[0-9.]+/[0-9]+", network)
            and re.fullmatch("project-[0-9a-f]{32}", marker), "invalid_identity")
    account = f"'{name}'@'{network}'"
    status = account_identity(cid, name, network, marker)
    target = Project(project)
    directory(target.root)
    folder = directory(STAGE / project)
    directory(folder / "run", 10001)
    config = env_values(project, active)
    if os.path.lexists(target.env):
        raw = private(target.env).decode()
        prior = dict(line.split("=", 1) for line in raw.splitlines())
        secret = prior.pop("JWT_SECRET_KEY")
        password = urlsplit(prior.pop("DATABASE_URL")).password
        redis_password = urlsplit(prior.pop("REDIS_URL")).password
        require(prior == config and all(re.fullmatch("[a-f0-9]{64}", s) for s in (secret, redis_password))
                and re.fullmatch("P[0-9a-f]{56}z9_", password), "configuration_drift")
    else:
        require(status == "absent" and name not in acl(cache, "USERS"), "foreign_account")
        secret = secrets.token_hex(32)
        password = "P" + secrets.token_hex(28) + "z9_"
        redis_password = secrets.token_hex(32)
        config.update(JWT_SECRET_KEY=secret,
                      DATABASE_URL=f"mysql+asyncmy://{name}:{quote(password, safe='')}@db:3306/parallellines?charset=utf8mb4",
                      REDIS_URL=f"redis://{name}:{redis_password}@redis:6379/0")
        persist(target.env, "".join(f"{k}={v}\n" for k, v in sorted(config.items())).encode())
    key = folder / "key"
    if not os.path.lexists(key):
        persist(key, secret.encode("ascii"))
    require(private(key) == secret.encode("ascii"), "key_conflict")
    if status == "absent":
        # 仅接受本机生成的固定字符集随机串，语句经容器本机套接字的标准输入送达。
        mysql(cid, f"CREATE USER {account} IDENTIFIED BY '{password}' "
              f"WITH MAX_USER_CONNECTIONS 1 ACCOUNT LOCK COMMENT '{marker}'")
        status = account_identity(cid, name, network, marker)
        require(status == "locked", "new_account_not_locked")
    if status == "locked":
        mysql(cid, ";\n".join(grants(project, network)))
    verify_grants(cid, project, network)
    cache_user(cache, project, redis_password)
    if status == "locked":
        mysql(cid, "ALTER USER " + account + " ACCOUNT UNLOCK")
    require(account_identity(cid, name, network, marker) == "open", "unlock_failed")


def prepare(active, version, phase):
    """全量检查固定专户槽位和表列，再按项目初始化。已存在的同名外部账号不作修改。"""
    cid, network = database()
    cache = redis_id()
    require(mysql(cid, "SELECT @@version LIKE '8.4.%', @@global.max_connections >= 30, "
                  "@@global.mandatory_roles = ''") == "1\t1\t1", "database_policy")
    require(re.fullmatch(r"[0-9.]+/[0-9]+", network), "unexpected_network")
    metadata = mysql(cid, "SELECT TABLE_NAME,COLUMN_NAME FROM information_schema.COLUMNS "
                     "WHERE TABLE_SCHEMA='parallellines'")
    tables = {}
    for entry in metadata.splitlines():
        table, col = entry.split("\t")
        tables.setdefault(table, set()).add(col)
    desk = json.loads(private(BASE / "desk-account.json"))
    require(re.fullmatch("desk-[a-f0-9]{32}", desk["marker"]) and
            account_sql.owns_procedure(cid, desk["marker"]), "fixed_lock_not_available")
    if not os.path.lexists(OWNER):
        require(not os.path.lexists(ROUTES) and not os.path.lexists(STAGE), "unknown_route_state")
        new = {"version": version, "network": network, "marker": "project-" + secrets.token_hex(16)}
        reserved = acl(cache, "USERS")
        for project in PROJECTS:
            name = name_for(project)
            require(not os.path.lexists(HOME / project) and name not in reserved and
                    account_identity(cid, name, network, new["marker"]) == "absent", "occupied_" + project)
        persist(OWNER, json.dumps(new).encode())
    state = json.loads(private(OWNER))
    require(state["version"] == version and state["network"] == network, "different_baseline")
    for project in PROJECTS:
        for table, ops in rights(project).items():
            require(table in tables and all(cols <= tables[table] for cols in ops.values()),
                    "policy_mismatch_" + project + "_" + table)
        env_values(project, active)
    directory(STAGE)
    for project in PROJECTS:
        phase("account_" + project)
        issue(cid, cache, network, project, state["marker"], active)
        print("prepared=" + project + " max_connections=1", flush=True)
    persist(STAGE / "enabled", b"v1\n")
