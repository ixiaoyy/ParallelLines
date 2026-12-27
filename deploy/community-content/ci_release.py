"""在现有内容服务镜像上挂载 GitHub 发布的只读 Python 文件，保留原容器供恢复。"""
import copy
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time

import rollout as r

ROOT = Path(__file__).resolve().parent
BASE = "sha256:18583c4e39dd8900f80a89dd208c69c5708325de7f2c38df7b74cabca5c9501f"
LABEL = r.PREFIX + "root"
POOL_LABEL = r.PREFIX + "pool-revision"
INITIAL_ID = "bf540a9de23094cff62c9dc6be14621b10c2f9d90fd039979fc55f903bb2872e"


def require(value, code):
    """校验失败立即停止，不打印容器配置。"""
    if not value:
        raise r.RolloutError(code)


def docker(*args, timeout=45):
    """以容器 ID 操作，不向其他进程输出配置。"""
    return r.run(args[0], ["docker", *args], timeout=timeout).strip()


def wait(cid):
    """容器心跳来自新实例首次完整轮询；不额外触发内容任务。"""
    deadline = time.monotonic() + 150
    while time.monotonic() < deadline:
        info = r.inspect(r.NAME)
        require(info and info["Id"] == cid and info["State"]["Running"], "worker_not_running")
        if info["State"]["Health"]["Status"] == "healthy":
            docker("exec", cid, "python", "-B", "-m", "app.workers.community_content_health")
            return
        time.sleep(4)
    raise r.RolloutError("heartbeat_timeout")


def pool_receipt(container, revision, *, running=False):
    """核原配额版本及两份代码；挂载来自独立目录，不纳入内容业务文件清单。"""
    require(re.fullmatch("[a-f0-9]{40}", revision) and container["Image"] == BASE
            and container["Config"]["Labels"].get(POOL_LABEL) == revision, "pool_identity_drift")
    root = r.RELEASE_BASE / ("pool-" + revision)
    path = root / "pool.json"
    require(path.is_file() and path.resolve(strict=True) == path, "pool_receipt_missing")
    record = json.loads(path.read_bytes())
    files = record["files"]
    require(record["phase"] == "active" and record["revision"] == revision
            and set(files) == POOL_FILES, "pool_receipt_drift")
    mounts = [m for m in container["HostConfig"]["Mounts"] if m["Target"] in files]
    require(len(mounts) == 2 and {m["Target"] for m in mounts} == POOL_FILES,
            "pool_mount_missing")
    for mount in mounts:
        name = mount["Target"]
        source = root / name[5:]
        require(mount["Type"] == "bind" and mount.get("ReadOnly") is True
                and mount["Source"] == str(source) and source.is_file()
                and source.resolve(strict=True) == source
                and hashlib.sha256(source.read_bytes()).hexdigest() == files[name],
                "pool_source_drift")
    if running:
        cid = container["Id"]
        actual = docker("exec", cid, "sha256sum", *files)
        require({p: h for h, p in (line.split() for line in actual.splitlines())} == files,
                "pool_runtime_drift")
        require(docker("exec", cid, "python", "-B", "-c", POOL_CHECK, timeout=20) == "pool_ok",
                "content_database_budget_mismatch")
    return record


POOL_FILES = {"/app/app/db/capacity.py", "/app/app/db/session.py"}
POOL_CHECK = """
from app.workers import community_content as worker
from app.db.session import engine, AsyncSessionLocal
from app.db.capacity import verify_role_engine
if (worker.engine is not engine or worker.AsyncSessionLocal is not AsyncSessionLocal
        or AsyncSessionLocal.kw["bind"] is not engine
        or verify_role_engine(engine, "community-content")["limit"] != 2):
    raise RuntimeError
print("pool_ok")
"""


def restore(record):
    """只恢复本轮容器，不覆盖后续发布，不回滚队列数据。"""
    old, new = record["old_id"], record["new_id"]
    current = r.inspect(r.NAME)
    require(not current or current["Id"] in (old, new), "newer_release")
    # 回退业务版本不能撤下后续目录依赖的连接上限；先验前像再动当前实例。
    if record.get("pool_revision"):
        before = current if current and current["Id"] == old else r.inspect(r.BACKUP)
        require(before and before["Id"] == old, "backup_changed")
        pool_receipt(before, record["pool_revision"])
    if current and current["Id"] == new:
        docker("update", "--restart=no", new)
        docker("stop", "--time", "30", new)
        docker("rename", new, r.FAILED)
    if not current or current["Id"] != old:
        require(r.inspect(r.BACKUP)["Id"] == old, "backup_changed")
        docker("rename", old, r.NAME)
    docker("update", "--restart=unless-stopped", old)
    if not r.inspect(r.NAME)["State"]["Running"]:
        docker("start", old)
    wait(old)
    if record.get("pool_revision"):
        pool_receipt(r.inspect(r.NAME), record["pool_revision"], running=True)
    record["phase"] = "restored"
    r.save(record)


# 新交接只增加策略模块和表映射，历史 13 文件版本仍可恢复。
BASE_FILES = {
    "app/core/community_content.py",
    "app/services/community_schedule.py",
    "app/services/scheduled_content.py",
    "app/services/overseas_content.py",
    "app/services/account_commands.py",
    "app/services/living_forum.py",
    "app/services/daily_reading.py",
    "app/services/daily_reading_provider.py",
    "app/workers/community_content.py",
    "app/workers/community_content_health.py",
    "scripts/collect_weibo_hot_search.py",
    "scripts/plan_living_forum_day.py",
    "scripts/publish_daily_reading.py",
}
CONTROL_FILES = {"app/models/operation.py", "app/services/community_control.py"}


def verify_files(files, enable_control):
    """限定原清单或完整新清单；不接受只交付一半的新模块。"""
    names = set(files)
    require(len(files) == len(names) and (
        names == BASE_FILES | CONTROL_FILES or (not enable_control and names == BASE_FILES)
    ), "incomplete_content_package")


def require_control_schema(container):
    """只在申请开通控制时，以现用内容实例核对新表可读；失败不停止旧实例。"""
    probe = (
        "import asyncio;from sqlalchemy import text;"
        "from app.db.session import AsyncSessionLocal,engine\n"
        "async def check():\n"
        " async with AsyncSessionLocal() as s:\n"
        "  await s.execute(text('SELECT task_key,version,slots,heartbeat_at,observation "
        "FROM operation_policies LIMIT 0'))\n"
        "  await s.execute(text('SELECT task_key,batch,status FROM task_operations LIMIT 0'))\n"
        "  await s.rollback()\n"
        " await engine.dispose()\n"
        "asyncio.run(asyncio.wait_for(check(),10));print('ready')"
    )
    require(docker("exec",container,"python","-B","-c",probe,timeout=18)=="ready",
            "control_schema_not_ready")


def apply(files, *, enable_control=False):
    """校验挂载和导入，保留上传及运行参数，只在内容队列空闲时切换。"""
    old = r.inspect(r.NAME)
    require(old and old["Image"] == BASE and old["HostConfig"]["RestartPolicy"]["Name"] == "unless-stopped"
            and old["Config"]["Cmd"] == ["python", "-m", "app.workers.community_content"], "base_drift")
    wait(old["Id"])
    expected = {"/app/" + f: hashlib.sha256((ROOT / f).read_bytes()).hexdigest() for f in files}
    previous = Path(old["Config"]["Labels"].get(LABEL, ""))
    planned = copy.deepcopy(old)
    pool_revision = old["Config"]["Labels"].get(POOL_LABEL)
    business_id = old["Id"]
    keep = {"/app/var"}
    if pool_revision is not None:
        pool = pool_receipt(old, pool_revision, running=True)
        keep.update(POOL_FILES)
        # 首次接续时业务标签仍属池切换前的容器；后续按各自 CI 业务回执核实。
        if pool["new_id"] == old["Id"]:
            business_id = pool["old_id"]
    # 原部署不自动开启；首次显式接入必须已由运维复核 0131 和原执行器归属。
    if enable_control:
        require_control_schema(old["Id"])
        env = [v for v in planned["Config"]["Env"] if not v.startswith("COMMUNITY_CONTENT_CONTROL_ENABLED=")]
        planned["Config"]["Env"] = [*env, "COMMUNITY_CONTENT_CONTROL_ENABLED=true"]
    mounts = planned["HostConfig"]["Mounts"]
    for item in list(mounts):
        target = item["Target"]
        if target in keep:
            continue
        require(target in expected and item["Source"] == str(previous / target[5:])
                and item.get("ReadOnly"), "unexpected_mount")
        mounts.remove(item)
    require(len(mounts) == len(keep) and {m["Target"] for m in mounts} == keep, "var_mount_missing")
    if previous.parent == r.RELEASE_BASE and previous.name.startswith("ci-"):
        prior = json.loads((previous / "rollout.json").read_text())
        require(prior["phase"] == "active" and prior["new_id"] == business_id
                and prior.get("pool_revision") == (pool_revision if business_id == old["Id"] else None),
                "receipt_drift")
        if prior["files"] == expected and planned["Config"]["Env"] == old["Config"]["Env"]:
            print("community unchanged")
            return
    else:
        require(business_id == INITIAL_ID, "initial_drift")
    # 临时检查进程不带线上环境、网络和数据挂载；只导入，不运行消费循环。
    flags = []
    if pool_revision:
        for m in mounts:
            if m["Target"] in POOL_FILES:
                flags.extend(["--mount", f'type=bind,src={m["Source"]},dst={m["Target"]},readonly'])
    for f in files:
        path = str(ROOT / f)
        flags.extend(["--mount", f"type=bind,src={path},dst=/app/{f},readonly"])
        mounts.append({"Type": "bind", "Source": path, "Target": "/app/" + f, "ReadOnly": True})
    docker("run", "--rm", "--network=none", "--read-only", "--tmpfs", "/tmp", *flags, BASE,
           "python", "-B", "-c", "from app.services.account_commands import build_provisioned_user;"
           "import app.services.living_forum, app.services.scheduled_content, app.workers.community_content"
           + (";import app.services.community_control" if CONTROL_FILES.issubset(files) else "")
           + ("\n" + POOL_CHECK if pool_revision else ""),
           timeout=75)
    record = {"transaction": ROOT.name, "old_id": old["Id"], "new_image": BASE,
              "phase": "prepared", "files": expected}
    if pool_revision:
        record["pool_revision"] = pool_revision
    record["new_id"] = r.create(planned, BASE, r.CANDIDATE, record)
    r.save(record)
    candidate = r.require_owned(r.inspect(r.CANDIDATE), record, "new")
    r.validate_config(planned, candidate)
    if pool_revision:
        pool_receipt(candidate, pool_revision)
    require(r.inspect(r.NAME)["Id"] == old["Id"], "old_changed")
    r.require_idle(old["Id"])
    try:
        docker("update", "--restart=no", old["Id"])
        docker("stop", "--time", "30", old["Id"])
        docker("rename", old["Id"], r.BACKUP)
        docker("rename", record["new_id"], r.NAME)
        docker("start", record["new_id"])
        wait(record["new_id"])
        if pool_revision:
            pool_receipt(r.inspect(r.NAME), pool_revision, running=True)
        actual = docker("exec", record["new_id"], "sha256sum", *expected)
        require({p: h for h, p in (line.split() for line in actual.splitlines())} == expected, "files_drift")
        record["phase"] = "active"
        r.save(record)
    except Exception:
        restore(record)
        raise
    print("community active", ROOT.name)


if __name__ == "__main__":
    os.umask(0o077)
    require(ROOT.parent == r.RELEASE_BASE and re.fullmatch(r"ci-[a-f0-9]{40}-[0-9]+-[0-9]+", ROOT.name),
            "unexpected_release_directory")
    files = re.findall(r"^COPY (\S+) /app/\1$", (ROOT / "Dockerfile").read_text(), re.M)
    enable = sys.argv[1:] == ["--enable-control"]
    verify_files(files, enable)
    r.RELEASES[ROOT.name] = (tuple(files), "previous_release_restored")
    r.select_release(ROOT)
    with r.mutation_lock():
        if sys.argv[1:] == ["recover"]:
            restore(json.loads(r.RECORD.read_text()))
        elif (not sys.argv[1:] or enable) and not r.RECORD.exists():
            apply(files, enable_control=enable)
        else:
            raise r.RolloutError("invalid_release_request")
