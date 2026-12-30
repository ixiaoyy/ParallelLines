"""首次准备一个任务专户。平台继续领取任务；新实例和调度交接由单独的发布动作负责。"""

import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import secrets
import sys
from urllib.parse import urlsplit

HERE = Path("/opt/parallellines/deploy/project-jobs") if __file__ == "<stdin>" else Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path[:0] = [str(HERE), str(ROOT / ".github/scripts"), str(ROOT / "deploy/project-api"),
                str(ROOT / "deploy/desk-api"), str(ROOT / "deploy/catalog-api")]

import release as project_release

sys.modules["project_release"] = project_release  # 复用日常操作器的配置和挂载校验。
from release_jobs import FLAGS, HOME, Worker, require_platform_worker
from release import BASE, persist, private, require, revision, run
from backend_pool_release import _base
from deploy_artifacts import read_release_state, running_release_containers
from release_preflight import verify_pool
from provision import acl, redis_id
from account_sql import owns_user
from prepare_account import database, mysql
from permissions import TASKS, rights, statements

PASSWORD = re.compile(r"P[0-9a-f]{56}z9_")
CACHE_KEY = "%R~parallellines:workspace:hot_list:v1:*"
PARAMETERS = ("BACKGROUND_JOB_POLL_SECONDS", "BACKGROUND_JOB_BATCH_SIZE",
              "BACKGROUND_JOB_RETRY_DELAY_SECONDS")


def environment(lines):
    """读本角色 0600 配置；不依赖镜像切换器的局部解析逻辑，不输出原值。"""
    values = {}
    for line in lines:
        key, sep, value = line.partition("=")
        require(sep and key and key not in values and value and value == value.strip()
                and value.isprintable(), "invalid_job_env")
        values[key] = value
    return values


def platform(expected, project):
    """核对实际 API 池、已挂载的通用执行器和本项目原调度参数，不读主站密钥。"""
    require(not os.path.lexists(BASE / "backend-role-pending.json")
            and not os.path.lexists(BASE / "job-mount-pending.json"), "platform_pending")
    allocation = json.loads(private(HOME / "capacity.json"))
    require(allocation == dict(version=revision(allocation["version"]), api=9, projects=6, jobs=3, reserve=4),
            "job_capacity_not_reserved")
    receipt = read_release_state(ROOT)["backend"]
    require(receipt and _base(receipt) == expected and receipt["containers"] == {
        name: running for name, running in running_release_containers().items() if name in ("api", "worker")
    }, "platform_receipt_changed")
    api = receipt["containers"]["api"]
    require(verify_pool("api", api) == 9, "job_capacity_not_ready")
    effective = require_platform_worker(project, {})
    flags = FLAGS[project] - {"REDIS_URL"}
    require(all(type(effective[f]) is bool for f in flags)
            and all(type(effective[k]) is int for k in PARAMETERS), "invalid_runtime_policy")
    return {"ENVIRONMENT": "production", **{k: str(effective[k]) for k in PARAMETERS},
            **{f: str(effective[f]).lower() for f in flags}}


def existing(cid, name, network, marker, limit):
    """同名、同网段但不属于本批的账号也不接管；限定连接额度和锁状态。"""
    total = mysql(cid, f"SELECT COUNT(*) FROM mysql.user WHERE User='{name}'")
    if total == "0":
        return None
    require(total == "1" and owns_user(cid, name, network, marker), "foreign_job_account")
    actual = mysql(cid, "SELECT max_user_connections,account_locked FROM mysql.user "
                  f"WHERE User='{name}' AND Host='{network}'")
    require(actual in (f"{limit}\tY", f"{limit}\tN"), "job_account_drift")
    return "locked" if actual.endswith("Y") else "open"


def database_objects(cid, project, guard):
    """只核对本角色的固定视图和过程。DDL 中断时不覆盖同名对象或其他定义者。"""
    definition = guard.replace("'", "")
    spec = rights(project)
    views = {k for k in spec if k.endswith(("_jobs_queue", "_content_runs"))}
    routines = {k for k, value in spec.items() if "EXECUTE" in value}
    view_ids = ",".join("'" + name + "'" for name in sorted(views))
    routine_ids = ",".join("'" + name + "'" for name in sorted(routines))
    found_views = mysql(cid, "SELECT TABLE_NAME,DEFINER,CHECK_OPTION,IS_UPDATABLE,SECURITY_TYPE "
                        "FROM information_schema.VIEWS WHERE TABLE_SCHEMA='parallellines' "
                        f"AND TABLE_NAME IN ({view_ids})")
    found_procs = mysql(cid, "SELECT ROUTINE_NAME,DEFINER,ROUTINE_TYPE,SECURITY_TYPE "
                        "FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA='parallellines' "
                        f"AND ROUTINE_NAME IN ({routine_ids})")
    if not found_views and not found_procs:
        # 同名已有普通表时也拒绝执行，不能当作空槽。
        require(mysql(cid, "SELECT COUNT(*) FROM information_schema.TABLES "
                      f"WHERE TABLE_SCHEMA='parallellines' AND TABLE_NAME IN ({view_ids})") == "0",
                "foreign_job_table")
        return False
    rows = [line.split("\t") for line in found_views.splitlines()]
    require(len(rows) == len(views) and {row[0] for row in rows} == views
            and all(len(row) == 5 and row[1] == definition and row[4] == "DEFINER"
                    and (row[2:4] == ["CASCADED", "YES"] if row[0].endswith("_jobs_queue") else row[2] == "NONE")
                    for row in rows)
            and set(found_procs.splitlines()) == {f"{name}\t{definition}\tPROCEDURE\tDEFINER" for name in routines},
            "incomplete_job_objects")
    return True


def verify_grants(cid, project, account):
    """使用与镜像启动时同一份列清单，拒绝额外角色、授权转授、缺列和全库权限。"""
    wanted = {(name, op): set(fields.split(",")) if fields else None
              for name, rules in rights(project).items() for op, fields in rules.items()}
    actual = {}
    for row in mysql(cid, "SHOW GRANTS FOR " + account).splitlines():
        grant, sep, subject = row.replace("`", "'").partition(" TO ")
        require(sep and subject == account, "job_grant_target")
        grant = grant.replace("'", "")
        if grant == "GRANT USAGE ON *.*":
            continue
        proc = re.fullmatch(r"GRANT EXECUTE ON PROCEDURE parallellines[.]([a-z_]+)", grant)
        if proc:
            require((proc[1], "EXECUTE") not in actual, "duplicate_grant")
            actual[proc[1], "EXECUTE"] = None
            continue
        table = re.fullmatch(r"GRANT (.+) ON parallellines[.]([a-z_]+)", grant)
        require(table, "job_grant_scope")
        for part in re.split(r",\s*(?=[A-Z])", table[1]):
            op = re.fullmatch(r"(SELECT|INSERT|UPDATE)(?:\s*\(([a-z_0-9, ]+)\))?", part)
            require(op and (table[2], op[1]) not in actual, "job_grant_operation")
            actual[table[2], op[1]] = set(op[2].replace(",", " ").split()) if op[2] else None
    require(actual == wanted, "job_grant_mismatch")


def cache_access(name, password):
    """管理中心热榜仅能 GET 专属模式。恢复时只重建丢失的 ACL，不覆盖已存在账号。"""
    cache = redis_id()
    require(re.fullmatch("[0-9a-f]{64}", password), "invalid_cache_password")
    digest = hashlib.sha256(password.encode("ascii")).hexdigest()
    present = name in acl(cache, "USERS")
    if not present:
        require(acl(cache, "SETUSER", name, "on", "resetchannels", CACHE_KEY, "+get",
                    value="#" + digest) == "OK", "job_cache_create")
    result = acl(cache, "GETUSER", name)
    require(isinstance(result, dict) and result["passwords"] == [digest] and "on" in result["flags"]
            and not result["channels"] and not result["selectors"] and result["keys"] in (CACHE_KEY, CACHE_KEY[2:])
            and set(result["commands"].split()) == {"-@all", "+get"}, "job_cache_grants")


def enroll(project, expected, restore_cache):
    """只在受信目录写本项目环境和回执，DDL 仅在确认空槽后执行，不修改调度权。"""
    worker = Worker(project)
    name, guard_name = f"pl_{project}_jobs", f"pl_{project}_jobs_guard"
    guard = f"'{guard_name}'@'localhost'"
    record = worker.root / "admission.json"
    policy = platform(expected, project) if not restore_cache else None
    cid, network = database()
    require(mysql(cid, "SELECT @@global.mandatory_roles='', @@global.max_connections=30")
            == "1\t1", "mysql_capacity_or_roles_changed")
    account = f"'{name}'@'{network}'"
    if not os.path.lexists(record):
        require(not restore_cache and worker.owner() == "platform" and not any(worker.root.iterdir())
                and mysql(cid, f"SELECT COUNT(*) FROM mysql.user WHERE User IN ('{name}','{guard_name}')") == "0"
                and not database_objects(cid, project, guard), "job_slot_not_empty")
        if project == "admin":
            require(name not in acl(redis_id(), "USERS"), "foreign_job_cache_account")
        saved = dict(project=project, network=network, platform=expected, marker="jobs-" + secrets.token_hex(16),
                     phase="reserved")
        persist(record, json.dumps(saved).encode())
    saved = json.loads(private(record))
    marker = saved["marker"]
    require(saved["project"] == project and saved["network"] == network
            and revision(saved["platform"]) == expected and re.fullmatch("jobs-[0-9a-f]{32}", marker),
            "job_receipt_mismatch")
    if not os.path.lexists(worker.env):
        require(saved["phase"] == "reserved" and policy is not None
                and existing(cid, name, network, marker, 1) is None, "job_env_missing")
        config = dict(policy, DATABASE_URL=f"mysql+asyncmy://{name}:P{secrets.token_hex(28)}z9_"
                                          "@db:3306/parallellines?charset=utf8mb4")
        if project == "admin":
            config["REDIS_URL"] = f"redis://{name}:{secrets.token_hex(32)}@redis:6379/0"
        persist(worker.env, "".join(f"{k}={v}\n" for k, v in config.items()).encode())
    config = environment(private(worker.env).decode().splitlines())
    if restore_cache:
        require(saved["phase"] == "ready", "job_admission_not_ready")
        worker.check()
        cache_access(name, urlsplit(config["REDIS_URL"]).password)
        print("job_cache=restored project=admin")
        return
    require(worker.owner() == "platform" and not os.path.lexists(worker.receipt)
            and {k: v for k, v in config.items() if k not in ("DATABASE_URL", "REDIS_URL")} == policy,
            "job_preparation_drift")
    worker.check()
    password = urlsplit(config["DATABASE_URL"]).password
    require(password and PASSWORD.fullmatch(password), "job_password_format")
    if saved["phase"] == "reserved":
        require(existing(cid, name, network, marker, 1) is None
                and existing(cid, guard_name, "localhost", marker, 0) is None
                and not database_objects(cid, project, guard), "job_ddl_unconfirmed")
        saved["phase"] = "applying"
        persist(record, json.dumps(saved).encode())
        mysql(cid, f"CREATE USER {account} IDENTIFIED BY '{password}' "
              f"WITH MAX_USER_CONNECTIONS 1 ACCOUNT LOCK COMMENT '{marker}'")
        mysql(cid, "\n".join(statements(project, network, marker)).removesuffix(";"))
        saved["phase"] = "verify"
        persist(record, json.dumps(saved).encode())
    require(saved["phase"] in ("verify", "ready"), "job_ddl_unconfirmed")
    require(existing(cid, guard_name, "localhost", marker, 0) == "locked"
            and database_objects(cid, project, guard), "job_objects_missing")
    verify_grants(cid, project, account)
    if project == "admin":
        cache_access(name, urlsplit(config["REDIS_URL"]).password)
    status = existing(cid, name, network, marker, 1)
    require(status == "locked" or status == "open", "job_account_missing")
    if status == "locked":
        mysql(cid, "ALTER USER " + account + " ACCOUNT UNLOCK")
    require(existing(cid, name, network, marker, 1) == "open", "job_account_not_unlocked")
    saved["phase"] = "ready"
    persist(record, json.dumps(saved).encode())
    print(f"job_account=ready project={project} connections=1 owner=platform")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("prepare", "restore-cache"))
    parser.add_argument("project", choices=TASKS)
    parser.add_argument("expected", type=revision)
    args = parser.parse_args()
    try:
        require(ROOT == Path.cwd() == Path("/opt/parallellines") and os.geteuid() == 0
                and sys.flags.isolated and sys.dont_write_bytecode, "wrong_host")
        require(args.action != "restore-cache" or args.project == "admin", "wrong_cache_project")
        os.umask(0o077)
        tls = runpy.run_path(str(ROOT / "deploy/nginx/run-deploy-with-tls-lock.py"))
        with tls["existing_tls_lock"](tls["LOCK_FILE"]):
            fd = os.open(HOME / args.project, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                enroll(args.project, args.expected, args.action == "restore-cache")
            finally:
                os.close(fd)
    except Exception as exc:
        from release import Refused
        from prepare_account import Stop

        label = str(exc) if isinstance(exc, (Refused, Stop)) and re.fullmatch("[a-z_0-9]+", str(exc)) else type(exc).__name__
        error = getattr(exc, "stderr", "") or ""
        if isinstance(error, str) and (found := re.search(r"\bERROR ([0-9]+)", error)):
            label = "mysql_" + found[1]
        raise SystemExit("job_enrollment_failed:" + label) from None
