"""单项目任务进程。配置、当前任务视图和目录租约三者都匹配时才开始领取。"""

import asyncio
import json
import os
from pathlib import Path
import re
import signal
import time

from sqlalchemy import select, text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.config import get_settings
from app.core.logging import configure_logging, get_logger
from app.db.capacity import create_role_engine, verify_role_engine
from app.models.background_job import BackgroundJob
from app.services.background_jobs import BackgroundJobService
from app.workers.job_control import ROOT, TASKS, batch_lease
from handler import PROJECT, TASK, handle, schedule

STATE = Path("/tmp/job-state")
LOG = get_logger("project.jobs")


def verify_grants(account, rows):
    """逐项核对镜像内的表列和固定过程，拒绝全库、角色、额外对象、授权转授与漏授。"""
    rules = Path(__file__).with_name("job-rights.json")
    expected = {
        (name, op): set(columns.split(",")) if columns else None
        for name, operations in json.loads(rules.read_bytes()).items()
        for op, columns in operations.items()
    }
    actual = {}
    for row in rows:
        grant, _, subject = row.replace("`", "").replace("'", "").partition(" TO ")
        if subject != account:
            raise RuntimeError("unexpected_job_grantee")
        if grant == "GRANT USAGE ON *.*":
            continue
        proc = re.fullmatch(r"GRANT EXECUTE ON PROCEDURE parallellines[.]([a-z_]+)", grant)
        if proc:
            actual[proc[1], "EXECUTE"] = None
            continue
        table = re.fullmatch(r"GRANT (.+) ON parallellines[.]([a-z_]+)", grant)
        if not table:
            raise RuntimeError("unexpected_job_scope")
        for clause in re.split(r",\s*(?=[A-Z])", table[1]):
            part = re.fullmatch(r"(SELECT|INSERT|UPDATE)(?:\s*\(([a-z0-9_, ]+)\))?", clause)
            if not part or (table[2], part[1]) in actual:
                raise RuntimeError("unexpected_job_privilege")
            actual[table[2], part[1]] = set(part[2].replace(",", " ").split()) if part[2] else None
    if actual != expected:
        raise RuntimeError("job_grants_mismatch")


def configuration():
    """只允许本项目专户、单连接配方和已固定的运行身份，拒绝主站密钥与邮件配置。"""
    settings = get_settings()
    url = make_url(settings.database_url)
    user = f"pl_{PROJECT}_jobs"
    revision = os.environ["JOB_REVISION"]
    if (
        os.environ["JOB_PROJECT"] != PROJECT or TASKS[PROJECT] != TASK
        or not re.fullmatch("[0-9a-f]{40}", revision)
        or settings.environment != "production"
        or url.drivername != "mysql+asyncmy" or url.host != "db" or url.database != "parallellines"
        or url.username != user or not url.password or url.port not in (None, 3306)
        or BackgroundJob.__tablename__ != user + "_queue"
        or any(k.upper().startswith(("JWT_", "SMTP_", "WORKSPACE_AI_")) for k in os.environ)
        or settings.background_job_poll_seconds <= 0 or settings.background_job_batch_size <= 0
    ):
        raise RuntimeError("invalid_job_runtime")
    return settings, user, revision


def heartbeat(revision, phase, generation):
    """以当前容器版本、领取阶段和控制文件代次发布单条原子回执。"""
    temp = STATE.with_suffix(".new")
    temp.write_text(f"{revision} {phase} {int(time.monotonic())} {generation}\n", encoding="ascii")
    temp.replace(STATE)


async def batch(factory, settings, stop, revision, generation):
    """一次只处理该角色的维护任务；已有不明结果时不换代重发。"""
    with batch_lease(PROJECT, "project") as owns:
        async with factory() as session:
            # 从平台交接时即确认是否有未决结果，不能把只读待命心跳当成可接管。
            pending = await session.scalar(select(BackgroundJob.id).where(
                BackgroundJob.status == "running",
            ).limit(1))
            await session.rollback()
            if pending is not None:
                raise RuntimeError("unconfirmed_running_job")
            if not owns or stop.is_set():
                return "standby"
            # 外部采集可超过一次健康轮询窗口，先确认本代已取得租约且无未决任务。
            heartbeat(revision, "claimed", generation)
            if PROJECT == "afei":
                await schedule(session, settings)
            jobs = BackgroundJobService(session)
            for _ in range(settings.background_job_batch_size):
                if stop.is_set():
                    break
                job = await jobs.run_next(
                    {TASK: handle}, worker_id=f"{PROJECT}-jobs", queues=("maintenance",),
                    retry_delay_seconds=settings.background_job_retry_delay_seconds,
                )
                if job is None:
                    break
            # 与原通用执行器顺序一致，先消费已有任务，再检查新的流程和订阅时点。
            if PROJECT != "afei" and not stop.is_set():
                await session.commit()
                await schedule(session, settings)
        return "idle"


async def run():
    """收到退出信号后只完成手上的操作；专户检查与任务领取复用同一个连接池。"""
    configure_logging()
    settings, user, revision = configuration()
    role = PROJECT + "-jobs"
    engine = create_role_engine(settings.database_url, role)
    if verify_role_engine(engine, role)["limit"] != 1:
        raise RuntimeError("invalid_job_capacity")
    stop = asyncio.Event()
    for sig in (signal.SIGINT, signal.SIGTERM):
        asyncio.get_running_loop().add_signal_handler(sig, stop.set)
    try:
        async with asyncio.timeout(10), engine.connect() as db:
            row = (await db.execute(text(
                "SELECT CURRENT_USER(),CURRENT_ROLE(),@@session.max_user_connections"
            ))).one()
            if row[0].partition("@")[0] != user or tuple(row[1:]) != ("NONE", 1):
                raise RuntimeError("invalid_job_account")
            verify_grants(row[0], (await db.execute(text("SHOW GRANTS"))).scalars())
            # 即使待命也验证视图可访问，不领取、变更或记录业务数据。
            await db.execute(select(BackgroundJob.id).where(BackgroundJob.id < 0).limit(1))
        factory = async_sessionmaker(engine, expire_on_commit=False)
        while not stop.is_set():
            try:
                # 暂停后必须有该代标记下的新心跳，不能凭上一个归属的旧回执恢复领取。
                generation = (ROOT / PROJECT / "owner").lstat().st_ino
                phase = await batch(factory, settings, stop, revision, generation)
                heartbeat(revision, phase, generation)
            except Exception as exc:
                # 失败后不能继续把进入批次前的回执当作可用性证明。
                STATE.unlink(missing_ok=True)
                LOG.error("job_iteration_failed", project=PROJECT, reason=type(exc).__name__)
            try:
                await asyncio.wait_for(stop.wait(), settings.background_job_poll_seconds)
            except TimeoutError:
                pass  # 到达轮询间隔，下一轮重新获取归属。
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(run())
