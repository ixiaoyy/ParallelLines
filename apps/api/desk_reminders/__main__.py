"""独立提醒执行器入口。配置、SQL 和上游异常可能包含凭据，日志只记录失败类型。"""

import asyncio
import sys

from desk_reminders.runtime import run

if __name__ == "__main__":
    try:
        asyncio.run(run())
    except Exception as exc:
        # 只输出已知交接失败原因，未知异常不得直接拼入驱动消息或配置内容。
        reason = type(exc).__name__
        if isinstance(exc, RuntimeError) and str(exc) in {
            "reminder_delivery_unconfirmed", "reminder_lock_busy", "reminder_lock_lost",
            "reminder_lock_unavailable", "reminder_lock_release_failed", "reminder_connection_lost",
            "reminder_settings_invalid", "reminder_vapid_invalid", "reminder_smtp_invalid",
        }:
            reason = str(exc)
        print(f"desk_reminders_stopped reason={reason}", file=sys.stderr)
        sys.exit(1)
