"""只读检查执行器完成的交接与轮询，不读取任务内容或另占数据库连接。"""

import json
import os
import re
import sys
import time
from dataclasses import dataclass
from pathlib import Path

from app.services.reminder_contract import Control, control

HEARTBEAT = Path("/tmp/desk-reminders-heartbeat")


def revision() -> str:
    """镜像与心跳只接受完整的发布版本。"""
    value = os.environ["REMINDER_REVISION"]
    if not re.fullmatch("[a-f0-9]{40}", value):
        raise ValueError("reminder_revision_invalid")
    return value


@dataclass(frozen=True)
class Health:
    """只记录渠道的启用状态；不保存地址、密钥、投递结果或任务标识。"""

    enabled: bool
    smtp: bool
    push: bool
    max_age: float

    def report(self, observed: Control) -> None:
        """只在本代控制文件仍有效时原子确认，不凭空续报长时间未返回的业务。"""
        if observed != control():
            return
        data = {
            "revision": revision(),
            "owner": observed.owner,
            "generation": observed.generation,
            "enabled": self.enabled,
            "smtp": self.smtp,
            "push": self.push,
            "at": time.monotonic(),
            "max_age": self.max_age,
        }
        temp = HEARTBEAT.with_suffix(".tmp")
        temp.write_text(json.dumps(data), encoding="ascii")
        temp.replace(HEARTBEAT)


def check(expected: str | None = None) -> dict:
    """默认核对当前归属，交接时还可指定预期归属；探测进程不加载投递配置。"""
    data = json.loads(HEARTBEAT.read_text(encoding="ascii"))
    current = control()
    if (
        expected is not None and expected != current.owner
        or data["revision"] != revision()
        or data["owner"] != current.owner
        or data["generation"] != current.generation
        or type(data["enabled"]) is not bool
        or type(data["smtp"]) is not bool
        or type(data["push"]) is not bool
        or not 0 <= time.monotonic() - data["at"] < data["max_age"]
    ):
        raise RuntimeError("reminder_heartbeat_unconfirmed")
    return {key: data[key] for key in ("revision", "owner", "smtp", "push", "enabled")}


if __name__ == "__main__":
    if len(sys.argv) > 2:
        sys.exit(2)
    try:
        print(json.dumps(check(*sys.argv[1:])))
    except (OSError, KeyError, RuntimeError, TypeError, ValueError):
        sys.exit(1)
