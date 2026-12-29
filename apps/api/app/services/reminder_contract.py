"""工作台生产者、主任务进程与提醒执行器共用的既有队列标识和单一交接权。"""

import os
import stat
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

REMINDER_TASK = "workspace_todo_send"
REMINDER_QUEUE = "notifications"
REMINDER_LOCK = "parallellines:workspace-todo:v1"
OWNER = Path("/run/parallellines-reminders/owner")
ReminderOwner = Literal["platform", "paused", "reminders"]


def read_owner() -> ReminderOwner:
    """只读平台持有的受控标记。缺失及损坏不是将提醒交还主进程的授权。"""
    parent = OWNER.parent
    if parent.resolve(strict=True) != parent:
        raise RuntimeError("reminder_control_unexpected_path")
    directory = parent.stat()
    if not stat.S_ISDIR(directory.st_mode) or directory.st_uid != 0 or directory.st_mode & 0o022:
        raise RuntimeError("reminder_control_permissions")
    fd = os.open(OWNER, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as source:
        info = os.fstat(fd)
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != 0
                or info.st_nlink != 1 or info.st_mode & 0o022):
            raise RuntimeError("reminder_owner_permissions")
        raw = source.read(16)
    if raw in (b"platform", b"platform\n"):
        return "platform"
    if raw in (b"paused", b"paused\n"):
        return "paused"
    if raw in (b"reminders", b"reminders\n"):
        return "reminders"
    raise RuntimeError("reminder_owner_invalid")


@dataclass(frozen=True)
class Control:
    """同名状态再次出现也必须重新确认，不能复用上次暂停或接管的回执。"""

    owner: ReminderOwner
    generation: str


def control() -> Control:
    """标记由宿主机原子替换；读取期间发生切换的旧代回执不会通过健康检查。"""
    info = OWNER.stat(follow_symlinks=False)
    return Control(read_owner(), f"{info.st_ino}:{info.st_mtime_ns}:{info.st_ctime_ns}")
