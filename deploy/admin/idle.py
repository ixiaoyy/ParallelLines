"""在原发布锁中等待空闲窗口；不持数据库锁、不领取或重排任务。"""

import re
import subprocess
import sys

PROBE = """
import asyncio
from datetime import datetime, UTC
from sqlalchemy import text
from app.db.session import engine

async def check():
    # 避开每五分钟的维护时间桶，确认没有正在处理或即将领取的原任务。
    stmt=text("SELECT /*+ MAX_EXECUTION_TIME(1200) */ id FROM background_jobs "
              "WHERE status='running' OR (status='queued' AND run_at <= UTC_TIMESTAMP() "
              "+ INTERVAL 30 SECOND) LIMIT 1")
    for _ in range(36):
        delta=int(datetime.now(UTC).timestamp())%300
        if 8 <= delta < 225:
            async with engine.connect() as db:
                busy=await db.scalar(stmt)
                await db.rollback()
            if busy is None:
                await engine.dispose()
                return
        await asyncio.sleep(3)
    raise RuntimeError("busy")

asyncio.run(asyncio.wait_for(check(),115))
print("idle")
"""


def wait() -> None:
    """只检查当前主站唯一的原 worker；不能核实即停在替换前。"""
    current = subprocess.check_output(
        [
            "docker",
            "ps",
            "--no-trunc",
            "--filter",
            "label=com.docker.compose.project=parallellines",
            "--filter",
            "label=com.docker.compose.service=worker",
            "--filter",
            "label=com.docker.compose.oneoff=False",
            "--format",
            "{{.ID}}",
        ],
        timeout=8,
        text=True,
    ).strip()
    if not re.fullmatch("[a-f0-9]{64}", current):
        raise SystemExit("expected_one_active_worker")
    state = subprocess.run(
        ["docker", "exec", "-i", current, "python", "-B", "-"],
        input=PROBE,
        capture_output=True,
        text=True,
        timeout=125,
    )
    if state.returncode or state.stdout.strip() != "idle":
        raise SystemExit("worker_busy_or_unknown")
    print("original_worker_queue_idle")


if __name__ == "__main__":
    try:
        wait()
    except (subprocess.SubprocessError, OSError) as exc:
        sys.exit("worker_guard_failed:" + type(exc).__name__)
