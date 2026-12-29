"""工作台受信会话的数据合同。主站本地处理订阅时不加载独立进程的鉴权实现。"""

from dataclasses import dataclass
from datetime import datetime

from app.models.user import User


@dataclass(frozen=True, slots=True)
class _Reference:
    """业务只需当前账号或会话的主键。"""

    id: str


@dataclass(frozen=True, slots=True)
class DeskLogin:
    """独立业务事务内复核后的会话及展示、勾选资格，不代表已获实际投递许可。"""

    user: User
    session: _Reference
    expires_at: datetime
    email_available: bool
    push_key: str | None
    sending_window: float | None = None
