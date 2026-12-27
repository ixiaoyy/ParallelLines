"""账号私有的公开版本计划、基线与投递回执。"""

from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IntegerPrimaryKeyMixin, TimestampMixin, id_column_type


class WorkspaceResearchSubscription(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "workspace_research_subscriptions"
    __table_args__ = (
        UniqueConstraint("user_id", "repository", name="uq_research_owner_repository"),
        Index("ix_research_due", "status", "next_at", "id"),
        CheckConstraint("status IN ('paused','active','cancelled')", name="ck_research_plan_state"),
        CheckConstraint("checks_used BETWEEN 0 AND 31", name="ck_research_usage"),
        {
            "comment": "私有研究订阅计划；不保存邮箱、令牌或发布正文。",
            "mysql_engine": "InnoDB", "mysql_charset": "utf8mb4",
        },
    )

    user_id: Mapped[str] = mapped_column(
        id_column_type(), ForeignKey("users.id", ondelete="CASCADE")
    )
    repository: Mapped[str] = mapped_column(String(140))
    revision: Mapped[int] = mapped_column(BigInteger)
    status: Mapped[str] = mapped_column(String(12))
    plan: Mapped[dict[str, Any]] = mapped_column(JSON)
    next_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    usage_month: Mapped[str | None] = mapped_column(String(7))
    checks_used: Mapped[int] = mapped_column(default=0)
    latest: Mapped[dict[str, Any] | None] = mapped_column(JSON(none_as_null=True))


class WorkspaceResearchEvent(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "workspace_research_events"
    __table_args__ = (
        UniqueConstraint("subscription_id", "scheduled_at", name="uq_research_slot"),
        UniqueConstraint("subscription_id", "registered_release_id", name="uq_research_release"),
        Index("ix_research_history", "subscription_id", "id"),
        {
            "comment": "已处理发布及投递尝试的账号私有回执，不保存收件地址。",
            "mysql_engine": "InnoDB", "mysql_charset": "utf8mb4",
        },
    )

    subscription_id: Mapped[str] = mapped_column(
        id_column_type(), ForeignKey("workspace_research_subscriptions.id", ondelete="CASCADE")
    )
    revision: Mapped[int] = mapped_column(BigInteger)
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finding: Mapped[str] = mapped_column(String(24))
    source_issue: Mapped[str | None] = mapped_column(String(24))
    registered_release_id: Mapped[int | None] = mapped_column(BigInteger)
    previous: Mapped[dict[str, Any] | None] = mapped_column(JSON(none_as_null=True))
    release: Mapped[dict[str, Any] | None] = mapped_column(JSON(none_as_null=True))
    email: Mapped[str] = mapped_column(String(16))
    email_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
