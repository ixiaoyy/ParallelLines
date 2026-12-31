"""在原发布锁中等待空闲窗口；不持数据库锁、不领取或重排任务。"""

import re
import subprocess
import sys

PROBE = '''
import asyncio
import signal
import sys
from datetime import datetime, UTC
from pathlib import Path
from sqlalchemy import text
from app.db.session import engine

managed = sys.argv[1:] == ["--managed"]
if managed:
    from app.workers import worker_state

def idle_boundary():
    """受管交接要求本代进程能处理 TERM 且已结束当前批次，旧入口沿用原维护窗口。"""
    if not managed:
        return 8 <= int(datetime.now(UTC).timestamp()) % 300 < 225
    status = Path("/proc/1/status").read_text().splitlines()
    caught = next(int(row.split()[1], 16) for row in status if row.startswith("SigCgt:"))
    return bool(caught & (1 << (signal.SIGTERM - 1))) and worker_state.check("idle")

async def check():
    """只读检查在途和未来三十秒的任务，事务结束后再次确认空闲边界。"""
    stmt = text(
        "SELECT /*+ MAX_EXECUTION_TIME(1200) */ id FROM background_jobs "
        "WHERE status='running' OR (status='queued' AND run_at <= UTC_TIMESTAMP() "
        "+ INTERVAL 30 SECOND) LIMIT 1"
    )
    for _ in range(36):
        if idle_boundary():
            async with engine.connect() as db:
                busy = await db.scalar(stmt)
                await db.rollback()
            # 查询期间可能开始新批次。旧版没有心跳，仍按查询前的原时间窗口判断。
            if busy is None and (not managed or idle_boundary()):
                await engine.dispose()
                return
        await asyncio.sleep(3)
    raise RuntimeError("busy")

asyncio.run(asyncio.wait_for(check(), 115))
print("idle")
'''


def wait(*, managed: bool = False) -> None:
    """只检查唯一在用的 worker。受管交接返回刚核过的容器 ID，其他调用保留原输出。"""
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
        ["docker", "exec", "-i", current, "python", "-B", "-", *(["--managed"] if managed else [])],
        input=PROBE,
        capture_output=True,
        text=True,
        timeout=125,
    )
    if state.returncode or state.stdout.strip() != "idle":
        raise SystemExit("worker_busy_or_unknown")
    print(current if managed else "original_worker_queue_idle")


if __name__ == "__main__":
    try:
        if sys.argv[1:] not in ([], ["--managed"]):
            sys.exit("unexpected_worker_guard_mode")
        wait(managed=bool(sys.argv[1:]))
    except (subprocess.SubprocessError, OSError) as exc:
        sys.exit("worker_guard_failed:" + type(exc).__name__)
