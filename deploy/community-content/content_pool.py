"""内容执行器限池交接。runner 打包本次受信源码，主机不检出、不覆盖旧版本和业务文件。"""

import copy
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from types import ModuleType

HEX_ID = re.compile("[a-f0-9]{64}")
SHA = re.compile("[a-f0-9]{40}")
SESSION = "/app/app/db/session.py"
CAPACITY = "/app/app/db/capacity.py"
# 唯一认可的旧会话源码（9e586f50）；不复制或加载新主站的 session 和环境。
BEFORE = b"""from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import get_settings

settings = get_settings()

engine = create_async_engine(settings.database_url, pool_pre_ping=True)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def get_session() -> AsyncIterator[AsyncSession]:
    async with AsyncSessionLocal() as session:
        yield session
"""
AFTER = BEFORE.replace(b", create_async_engine", b"").replace(
    b"from app.core.config import get_settings",
    b"from app.core.config import get_settings\nfrom app.db.capacity import create_role_engine",
).replace(
    b"create_async_engine(settings.database_url, pool_pre_ping=True)",
    b'create_role_engine(settings.database_url, "community-content")',
)

# 仅看队列是否有在途或即将到期任务和命名锁是否存在，不领取、不读取载荷或获取锁。
PROBE = r"""
import asyncio
from datetime import datetime, timedelta
from sqlalchemy import select, text
from app.db.base import utcnow
from app.db.session import AsyncSessionLocal, engine
from app.models.background_job import BackgroundJob as Job

async def check():
    async with AsyncSessionLocal() as db:
        active = Job.status == "running"
        soon = (Job.status == "queued") & (Job.run_at <= utcnow() + timedelta(minutes=15))
        query = select(Job.id).where(Job.queue == "community_content")
        running = await db.scalar(query.where(active).limit(1)) is not None
        pending = await db.scalar(query.where(soon).limit(1)) is not None
        owned = await db.scalar(text("SELECT IS_USED_LOCK(:name) IS NOT NULL"),
                                {"name": "parallellines:community-content:v1"})
        await db.rollback()
    await engine.dispose()
    print(int(running), int(pending), int(owned))

asyncio.run(asyncio.wait_for(check(), timeout=8))
"""
WORKER = r"""
from app.workers import community_content as worker
from app.workers.community_content_health import HEARTBEAT, worker_is_healthy
import sys

if (worker.WORKER_LOCK != "parallellines:community-content:v1" or worker.engine is not engine
        or worker.AsyncSessionLocal is not AsyncSessionLocal or AsyncSessionLocal.kw["bind"] is not engine):
    raise RuntimeError
if not worker_is_healthy() or datetime.fromisoformat(HEARTBEAT.read_text().strip()) <= datetime.fromisoformat(sys.argv[1]):
    raise RuntimeError
"""
LIMITED = r"""
from app.db.capacity import verify_role_engine
if verify_role_engine(engine, "community-content")["limit"] != 2:
    raise RuntimeError
"""


def digest(data):
    """与 CI 已登记的文件口径一致，只比对源码，不散列运行环境。"""
    return hashlib.sha256(data).hexdigest()


def module(name, source):
    """载入与入口同包的固定 helper，不从主机目录搜索脚本。"""
    helper = ModuleType(name)
    helper.__file__ = "/opt/parallellines/.deployment/community-content/" + name + ".py"
    sys.modules[name] = helper
    exec(compile(source, helper.__file__, "exec"), helper.__dict__)
    return helper


def safe_file(path):
    """只承认原版目录下的常规文件，拒绝重定向或替换后的路径。"""
    return path.is_file() and path.resolve(strict=True) == path


def window():
    """避开北京时间各次调度前 15 分钟和整个半小时宽限窗口。"""
    now = datetime.now(timezone(timedelta(hours=8)))
    return all(not -15 <= (now.hour - hour) * 60 + now.minute < 30 for hour in (10, 14, 18))


class Transition:
    """一次操作绑定一个目标 SHA 和一个在用前像，保留可独立恢复的原容器。"""

    def __init__(self, revision, capacity):
        ci.require(SHA.fullmatch(revision), "bad_revision")
        self.revision = revision
        self.directory = r.RELEASE_BASE / ("pool-" + revision)
        self.receipt = self.directory / "pool.json"
        self.files = {SESSION: AFTER, CAPACITY: capacity}
        self.backup = r.NAME + "-before-pool-" + revision
        self.pending = r.NAME + "-pool-" + revision
        self.var = r.RELEASE_BASE / "20261115-h1" / "var"
        self.label = ci.POOL_LABEL

    def save(self, record, phase):
        """仅写独立阶段回执；不改原业务版本的 rollout.json。"""
        record["phase"] = phase
        temporary = self.receipt.with_suffix(".tmp")
        with temporary.open("x", encoding="ascii") as output:
            json.dump(record, output)
            output.flush()
            os.fsync(output.fileno())
        temporary.replace(self.receipt)

    def read_record(self):
        """回执缺失或实例身份非法时不能据此重建或启动消费者。"""
        ci.require(safe_file(self.receipt), "pool_receipt_missing")
        record = json.loads(self.receipt.read_bytes())
        ci.require(
            record["revision"] == self.revision and HEX_ID.fullmatch(record["old_id"])
            and (not record.get("new_id") or HEX_ID.fullmatch(record["new_id"]))
            and record["phase"] in ("prepared", "created", "stopped", "active", "restored"),
            "pool_receipt_invalid",
        )
        return record

    def business(self, old):
        """只接受原签收容器或固定基底、可核实回执和完整只读清单的 CI 版本。"""
        ci.require(old and old["Image"] == ci.BASE and HEX_ID.fullmatch(old["Id"])
                   and old["Config"]["Cmd"] == ["python", "-m", "app.workers.community_content"]
                   and old["HostConfig"]["NetworkMode"] == "parallellines_default",
                   "base_drift")
        labels = old["Config"]["Labels"]
        tag = labels[r.PREFIX + "release"]
        initial = tag == "20261117-overseas-render"
        ci.require(self.label not in labels and (
            (initial and old["Id"] == ci.INITIAL_ID) or re.fullmatch("ci-[a-f0-9]{40}-[0-9]+-[0-9]+", tag)
        ), "business_version_drift")
        previous = r.RELEASE_BASE / tag
        receipt = previous / "rollout.json"
        ci.require(safe_file(receipt), "business_receipt_missing")
        prior = json.loads(receipt.read_bytes())
        ci.require(prior["phase"] == ("installed" if initial else "active")
                   and prior["new_id"] == old["Id"] and prior["new_image"] == ci.BASE
                   and labels[ci.LABEL] == str(previous)
                   and labels[r.PREFIX + "transaction"] == prior["transaction"],
                   "business_receipt_drift")
        files = {} if initial else prior["files"]
        if not initial:
            ci.verify_files([p.removeprefix("/app/") for p in files], False)
        mounts = old["HostConfig"]["Mounts"]
        ci.require(len(mounts) == len(files) + 1 and not old["HostConfig"].get("Binds"),
                   "unexpected_mounts")
        locations = {m["Target"]: m for m in mounts}
        ci.require(set(locations) == {"/app/var", *files}, "unexpected_mounts")
        for target, item in locations.items():
            var = target == "/app/var"
            source = self.var if var else previous / target[5:]
            ci.require(item["Type"] == "bind" and item["Source"] == str(source)
                       and bool(item.get("ReadOnly")) != var, "mount_drift")
            if not var:
                ci.require(safe_file(source) and digest(source.read_bytes()) == files[target],
                           "business_file_drift")
        ci.require(self.var.is_dir() and self.var.resolve() == self.var, "var_mount_drift")
        # 复用 create 的原版本标签，容量身份另记。旧脚本的回执路径绝不用于写入。
        r.RELEASES.setdefault(tag, ((), "previous_release_restored"))
        r.select_release(previous)
        return files

    def one(self, identifier):
        """拒绝并行运行的历史容器或候选；无消费者时要求两个清单都为空。"""
        for selector in ("name=^/" + r.NAME, "label=" + r.PREFIX + "release"):
            ids = ci.docker("ps", "-q", "--no-trunc", "--filter", selector).splitlines()
            ci.require(ids == ([identifier] if identifier else []), "worker_inventory_drift")

    def queue(self, worker=None, *, limited=False, switching=False, health_only=False):
        """运行时用内容实例复核心跳和锁；无可用实例时借同项目健康 API 只读排队状态。"""
        args = []
        probe = PROBE
        if worker:
            cid = worker["Id"]
            args = [worker["State"]["StartedAt"]]
            probe = probe.replace("async def check():", WORKER + (LIMITED if limited else "")
                                  + "\nasync def check():")
        else:
            cid = ci.docker("ps", "-q", "--no-trunc", "--filter", "label=com.docker.compose.project=parallellines",
                            "--filter", "label=com.docker.compose.service=api",
                            "--filter", "label=com.docker.compose.oneoff=False",
                            "--filter", "health=healthy")
            ci.require(HEX_ID.fullmatch(cid), "api_probe_unavailable")
        state = ci.docker("exec", cid, "python", "-B", "-c", probe, *args, timeout=20)
        ci.require(re.fullmatch("[01] [01] [01]", state), "queue_probe_invalid")
        busy, soon, owned = state.split()
        if not health_only:
            ci.require(busy == "0", "content_queue_busy")
        if switching:
            ci.require(soon == "0" and window(), "content_slot_near")
        if worker:
            ci.require(owned == "1", "content_lock_missing")
        return owned == "1"

    def verify_running(self, worker, expected, *, limited=False, switching=False, health_only=False):
        """核对原清单、实际执行文件、健康及持锁状态，不从基底标签推断运行源码。"""
        self.one(worker["Id"])
        ci.require(worker["State"]["Running"] and worker["State"]["Health"]["Status"] == "healthy"
                   and worker["HostConfig"]["RestartPolicy"]["Name"] == "unless-stopped",
                   "worker_not_healthy")
        # 首装 manage.py 的持久化目录跟随 h1，后续只读源码或容量交接绝不能迁空快照。
        var = [m for m in worker["Mounts"] if m["Destination"] == "/app/var"]
        ci.require(len(var) == 1 and var[0]["Type"] == "bind" and var[0]["Source"] == str(self.var)
                   and var[0]["RW"] is True, "snapshot_mount_drift")
        wanted = dict(expected)
        if limited:
            # 读取本轮记录的真实版本，历史状态查询不依赖最新主干的工厂内容。
            wanted.update(ci.pool_receipt(worker, self.revision)["files"] if health_only
                          else {name: digest(data) for name, data in self.files.items()})
        else:
            wanted[SESSION] = digest(BEFORE)
        raw = ci.docker("exec", worker["Id"], "sha256sum", *wanted, timeout=15)
        hashes = {path: sha for sha, path in (row.split() for row in raw.splitlines())}
        ci.require(hashes == wanted, "runtime_source_drift")
        self.queue(worker, limited=limited, switching=switching, health_only=health_only)

    def status(self):
        """返回本轮回执；只在确认为现用、健康且仍持锁时报告已验收，不要求队列空闲。"""
        record = self.read_record()
        result = {"complete": True, "old_id": record["old_id"],
                  "phase": record["phase"], "verified": False}
        if record["phase"] == "active":
            try:
                old, live = r.inspect(self.backup), r.inspect(r.NAME)
                ci.require(old and old["Id"] == record["old_id"]
                           and not old["State"]["Running"], "backup_drift")
                files = self.business(old)
                self.candidate(live, record, old)
                self.verify_running(live, files, limited=True, health_only=True)
            except Exception:
                # 不能把持有回执当作健康；保留可恢复的前像，供独立入口重新严格校验。
                return result
            result["verified"] = True
        return result

    def check(self):
        """校验现有实例和恢复所需目录；检查本身不创建事务或候选。"""
        ci.require(not self.directory.exists() and not self.directory.is_symlink(),
                   "pool_release_exists")
        ci.require(not r.inspect(self.pending) and not r.inspect(self.backup), "name_conflict")
        old = r.inspect(r.NAME)
        files = self.business(old)
        self.verify_running(old, files, switching=True)
        return old

    def plan(self, old):
        """保持全部运行参数、业务目录和凭据，只允许两个受限映射与独立容量标签。"""
        planned = copy.deepcopy(old)
        planned["Config"]["Labels"][self.label] = self.revision
        # 停止态候选不得因宿主机重启与原消费者并行；首轮健康后再恢复原重启策略。
        planned["HostConfig"]["RestartPolicy"]["Name"] = "no"
        for target in self.files:
            planned["HostConfig"]["Mounts"].append({
                "Type": "bind", "Source": str(self.directory / target[5:]),
                "Target": target, "ReadOnly": True,
            })
        return planned

    def candidate(self, candidate, record, old):
        """恢复前拒绝未知实例或更晚的交接，不按可变容器名直接停机。"""
        ci.require(candidate and candidate["Id"] == record.get("new_id")
                   and candidate["Image"] == ci.BASE, "candidate_identity_drift")
        planned = self.plan(old)
        ci.require(all(candidate["Config"][key] == planned["Config"][key]
                       for key in ("Labels", "Env", "Cmd", "Entrypoint"))
                   and candidate["HostConfig"]["Mounts"] == planned["HostConfig"]["Mounts"],
                   "candidate_configuration_drift")

    def apply(self, expected):
        """锁内再次复核，先建立停止态候选再停旧实例。中断可通过独立回执恢复。"""
        old = self.check()
        ci.require(old["Id"] == expected, "baseline_changed")
        self.directory.mkdir(mode=0o700)
        record = {"revision": self.revision, "old_id": expected,
                  "files": {name: digest(data) for name, data in self.files.items()}}
        self.save(record, "prepared")
        for target, body in self.files.items():
            source = self.directory / target[5:]
            source.parent.mkdir(parents=True, exist_ok=True)
            with source.open("xb") as stream:
                stream.write(body)
                os.fsync(stream.fileno())
            source.chmod(0o444)

        planned = self.plan(old)
        labels = old["Config"]["Labels"]
        cid = r.create(planned, ci.BASE, self.pending, {"transaction": labels[r.PREFIX + "transaction"]})
        ci.require(HEX_ID.fullmatch(cid), "candidate_id_missing")
        record["new_id"] = cid
        self.save(record, "created")
        new = r.inspect(self.pending)
        self.candidate(new, record, old)
        r.validate_config(planned, new)
        live = r.inspect(r.NAME)
        ci.require(live and live["Id"] == expected and live["Config"] == old["Config"]
                   and live["HostConfig"] == old["HostConfig"], "baseline_changed")
        prior = self.business(live)
        self.verify_running(live, prior, switching=True)
        try:
            ci.docker("update", "--restart=no", expected)
            ci.docker("stop", "--time", "30", expected)
            self.one(None)
            ci.require(not self.queue(), "content_lock_not_released")
            self.save(record, "stopped")
            ci.docker("rename", expected, self.backup)
            ci.docker("rename", cid, r.NAME)
            ci.docker("start", cid)
            ci.wait(cid)
            ci.docker("update", "--restart=unless-stopped", cid)
            active = r.inspect(r.NAME)
            self.candidate(active, record, old)
            self.verify_running(active, prior, limited=True)
            self.save(record, "active")
        except Exception:
            try:
                self.recover(record)
            except Exception:
                raise r.RolloutError("pool_transition_recovery_unconfirmed") from None
            raise r.RolloutError("pool_transition_failed_restored") from None

    def recover(self, record):
        """只恢复本轮旧容器；仍有消费者时先看任务，已停机时不因调度窗口阻断救援。"""
        active = r.inspect(r.NAME)
        backup = r.inspect(self.backup)
        original = record["old_id"]
        if active and active["Id"] == original:
            ci.require(not backup, "backup_name_conflict")
            old = active
        else:
            old = backup
        ci.require(old and old["Id"] == original, "original_not_available")
        files = self.business(old)
        if active and active["Id"] != original:
            self.candidate(active, record, old)
            ci.require(not old["State"]["Running"] and not r.inspect(self.pending), "backup_drift")
            cid = active["Id"]
            self.one(cid if active["State"]["Running"] else None)
            # 非健康候选可能没有完成首次轮询；不依赖其 Python 环境或上一轮心跳。
            self.queue(switching=active["State"]["Running"] and record["phase"] == "active")
            ci.docker("update", "--restart=no", cid)
            if active["State"]["Running"]:
                ci.docker("stop", "--time", "30", cid)
            self.one(None)
            ci.docker("rename", cid, self.pending)
        if not old["State"]["Running"]:
            self.one(None)
            ci.require(not self.queue(), "content_lock_not_released")
        if backup:
            ci.docker("rename", original, r.NAME)
        ci.docker("update", "--restart=unless-stopped", original)
        if not old["State"]["Running"]:
            ci.docker("start", original)
        ci.wait(original)
        self.verify_running(r.inspect(r.NAME), files)
        self.save(record, "restored")


def run(args, capacity):
    """check/status 不写主机；变更操作只承认审核过的旧实例 ID 和已有管理锁。"""
    action, revision, expected = args
    site = Transition(revision, capacity)
    lock = site.var.parent / ".manage.lock"
    if action == "status" and expected == "none":
        return site.status()
    ci.require(safe_file(lock), "content_management_lock_missing")
    if action == "check" and expected == "none":
        return {"complete": True, "ready": True, "old_id": site.check()["Id"]}
    ci.require(action in ("apply", "recover") and HEX_ID.fullmatch(expected), "bad_request")
    with r.mutation_lock():
        if action == "apply":
            site.apply(expected)
        else:
            record = site.read_record()
            ci.require(record["old_id"] == expected, "wrong_preimage")
            site.recover(record)
    return {"complete": True}


def execute(rollout, release, capacity):
    """仅暴露固定状态码及交接必需的原实例 ID；底层异常和运行环境不进日志。"""
    global r, ci
    os.umask(0o077)
    try:
        r = module("rollout", rollout)
        ci = module("content_ci_release", release)
        result = run(sys.argv[1:], capacity)
    except Exception as exc:
        code = "pool_check_failed"
        if type(exc).__name__ == "RolloutError" and re.fullmatch("[a-z_]{1,80}", str(exc)):
            code = str(exc)
        result = {"complete": False, "error": code}
    print(json.dumps(result, separators=(",", ":")))
    return 0 if result["complete"] else 1


# RUNNER_ONLY
def pack(output):
    """只打包同次提交的固定操作器、历史辅助函数和容量工厂。"""
    root = Path(__file__).resolve().parent
    body = Path(__file__).read_text(encoding="utf-8").split("\n# RUNNER_ONLY\n")[0]
    paths = [root / "releases/rollout.py", root / "ci_release.py",
             root.parents[1] / "apps/api/app/db/capacity.py"]
    sources = []
    for path in paths:
        if not safe_file(path):
            raise ValueError("invalid deployment source")
        data = path.read_bytes()
        compile(data, str(path), "exec")
        sources.append(data)
    compile(AFTER, SESSION, "exec")
    program = body + "\nraise SystemExit(execute(*" + repr(sources) + "))\n"
    compile(program, "content-pool", "exec")
    output.write_text(program, encoding="utf-8")


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["pack"])
    parser.add_argument("--output", type=Path, required=True)
    pack(parser.parse_args().output)
