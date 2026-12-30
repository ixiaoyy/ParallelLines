"""三个业务的调度和领取共用同一个交接点，投递仍由原 mail 队列负责。"""

import os
import stat
from collections.abc import AsyncIterator, Iterator
from contextlib import ExitStack, asynccontextmanager, contextmanager
from pathlib import Path

from app.core.logging import get_logger

TASKS = {"afei": "afei_life_tick", "admin": "automation_run", "desk": "workspace_research_check"}
ROOT = Path("/run/parallellines-job-owners")


@contextmanager
def batch_lease(project: str, owner: str) -> Iterator[bool]:
    """只在持有对应目录租约时读取归属。锁留到事务和在途网络调用结束，不随标记替换失效。"""
    import fcntl

    if project not in TASKS or owner not in ("platform", "project"):
        raise ValueError("invalid_job_owner")
    fd = os.open(ROOT / project, os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY)
    try:
        info = os.fstat(fd)
        if info.st_uid or info.st_mode & 0o022:
            raise ValueError("unsafe_owner_directory")
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
            return
        mark = os.open("owner", os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
        with os.fdopen(mark, "rb") as stream:
            meta = os.fstat(stream.fileno())
            if not stat.S_ISREG(meta.st_mode) or meta.st_uid or meta.st_mode & 0o022 or meta.st_nlink != 1:
                raise ValueError("unsafe_job_owner")
            state = stream.read(16)
        if state not in (b"platform\n", b"paused\n", b"project\n"):
            raise ValueError("unknown_job_owner")
        if state != (owner + "\n").encode():
            os.close(fd)
            fd = -1
            yield False
            return
        yield True
    finally:
        if fd >= 0:
            os.close(fd)


@asynccontextmanager
async def platform_exclusions() -> AsyncIterator[frozenset[str]]:
    """原部署未启用交接时保持原行为。受控目录异常只停止对应业务，不拦截邮件、备份等任务。"""
    mode = os.getenv("PROJECT_JOB_OWNERS", "embedded")
    if mode == "embedded" and not os.path.lexists(ROOT):
        yield frozenset()
        return
    if mode != "v1":
        # 挂载尚在但开关异常不能回到无锁消费，也不能拖垮邮件和备份等公共任务。
        get_logger("worker.job_control").error("invalid_job_ownership_mode")
        yield frozenset(TASKS.values())
        return
    excluded = set()
    with ExitStack() as stack:
        for project, task in TASKS.items():
            try:
                if not stack.enter_context(batch_lease(project, "platform")):
                    excluded.add(task)
            except (OSError, ValueError) as exc:
                excluded.add(task)
                get_logger("worker.job_control").error(
                    "job_owner_unavailable", project=project, reason=type(exc).__name__,
                )
        yield frozenset(excluded)
