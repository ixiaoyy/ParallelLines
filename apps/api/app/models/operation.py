"""原执行器共用的控制与观测信息。不是新的执行队列。"""

from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IntegerPrimaryKeyMixin, TimestampMixin


class TaskPolicy(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "operation_policies"
    __table_args__ = (
        UniqueConstraint("task_key", name="uq_operation_policy_task"),
        {"comment": "原任务的排期策略和最近一次观测；无记录时遵循原调度。"},
    )

    task_key: Mapped[str] = mapped_column(String(64))
    version: Mapped[int] = mapped_column(Integer, default=0)
    slots: Mapped[list[str] | None] = mapped_column(
        JSON(none_as_null=True), comment="空数组暂停，NULL 未接管。"
    )
    heartbeat_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    observation: Mapped[dict | None] = mapped_column(
        JSON(none_as_null=True), comment="限定的原生状态摘要。"
    )


class TaskOperation(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "task_operations"
    __table_args__ = (
        UniqueConstraint("task_key", "batch", name="uq_task_operation_batch"),
        Index("ix_task_operation_state", "status", "id"),
        Index("ix_task_operation_latest", "task_key", "id"),
        {"comment": "一次性操作申请和原执行器回执；同任务同批次不再派发。"},
    )

    task_key: Mapped[str] = mapped_column(String(64))
    batch: Mapped[str] = mapped_column(String(80), comment="业务批次或目标版本，不保存命令。")
    action: Mapped[str] = mapped_column(String(24))
    status: Mapped[str] = mapped_column(String(24))
    requested_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    approved_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    receipt: Mapped[dict | None] = mapped_column(
        JSON(none_as_null=True), comment="结果码、条数、版本与运行编号。"
    )
