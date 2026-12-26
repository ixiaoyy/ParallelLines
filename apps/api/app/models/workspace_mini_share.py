"""按次创建的不可变空模板快照；不关联本机应用实例。"""

from datetime import datetime

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IntegerPrimaryKeyMixin, TimestampMixin, id_column_type


class WorkspaceMiniAppShare(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "workspace_mini_app_shares"
    __table_args__ = (
        UniqueConstraint("code", name="uq_mini_share_code"),
        UniqueConstraint("author_id", "request_id", name="uq_mini_share_request"),
        CheckConstraint(
            "state IN ('unlisted','pending','approved','rejected')", name="ck_mini_share_state"
        ),
        CheckConstraint("template_version >= 1", name="ck_mini_share_version"),
        Index("ix_mini_share_owner", "author_id", "id"),
        Index("ix_mini_share_publication", "state", "revoked_at", "id"),
        {
            "comment": "工作台空模板分享、投稿审核及撤回；不含作者实例数据。",
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
        },
    )

    author_id: Mapped[str] = mapped_column(
        id_column_type(), ForeignKey("users.id", ondelete="CASCADE")
    )
    code: Mapped[str] = mapped_column(String(32))
    request_id: Mapped[str] = mapped_column(String(36))
    template_version: Mapped[int] = mapped_column(SmallInteger)
    config: Mapped[dict[str, object]] = mapped_column(JSON)
    state: Mapped[str] = mapped_column(String(16))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewed_by: Mapped[str | None] = mapped_column(
        id_column_type(), ForeignKey("users.id", ondelete="SET NULL")
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
