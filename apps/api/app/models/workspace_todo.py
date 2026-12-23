"""独立的账号待办快照和定时索引；不复用布局同步正文。"""

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, BigInteger, DateTime, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, id_column_type


class WorkspaceTodos(TimestampMixin, Base):
    __tablename__ = "workspace_todos"
    __table_args__ = {"comment": "用户主动开启的私人待办清单；设备仅引用已订阅端点。"}

    user_id: Mapped[str] = mapped_column(
        id_column_type(), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True,
        autoincrement=False,
    )
    revision: Mapped[int] = mapped_column(BigInteger, nullable=False)
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False)
    preferences: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    devices: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)


class WorkspaceReminder(TimestampMixin, Base):
    __tablename__ = "workspace_todo_reminders"
    __table_args__ = (
        UniqueConstraint("user_id", "task_id", name="uq_todo_owner_task"),
        Index("ix_todo_next", "next_at", "id"),
        {"comment": "按事项维护下一次触发时间；计划被替换时旧队列凭证立即失效。"},
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        id_column_type(), ForeignKey("workspace_todos.user_id", ondelete="CASCADE")
    )
    task_id: Mapped[str] = mapped_column(String(64))
    next_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    occurrence: Mapped[str | None] = mapped_column(String(10))
    queued_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
