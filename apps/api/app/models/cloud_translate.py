"""扩展云翻译的日用量，不存原文、账号、访问令牌或厂商凭据。"""

from datetime import date

from sqlalchemy import BigInteger, Date, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class CloudTranslateDailyUsage(Base):
    __tablename__ = "cloud_translate_daily_usage"
    __table_args__ = {
        "comment": "扩展云翻译 UTC 日用量，仅统计送往各引擎的请求数和原文字节数。",
    }

    day: Mapped[date] = mapped_column(Date, primary_key=True, comment="按 UTC 计算的用量归属日期。")
    engine: Mapped[str] = mapped_column(
        String(32), primary_key=True, comment="云翻译引擎标识，不存厂商凭据。"
    )
    request_count: Mapped[int] = mapped_column(
        BigInteger, nullable=False, server_default=text("0"),
        comment="已为上游调用登记的请求数，失败不回退。",
    )
    request_bytes: Mapped[int] = mapped_column(
        BigInteger, nullable=False, server_default=text("0"),
        comment="已登记的原文 UTF-8 字节数，不保存原文。",
    )
