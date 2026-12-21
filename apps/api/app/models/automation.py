"""管理中心的受控流程、不可变版本与候选复核。执行进度仍由原后台队列持有。"""

from datetime import datetime

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects import mysql
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IntegerPrimaryKeyMixin, TimestampMixin, id_column_type, utcnow


class AutomationWorkflow(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "automation_workflows"
    __table_args__ = (
        UniqueConstraint("name", name="uq_automation_workflow_name"),
        Index("ix_automation_workflow_due", "enabled", "next_run_at", "id"),
        {"comment": "管理员流程与计划，新增及编辑后默认停用。"},
    )

    name: Mapped[str] = mapped_column(String(96))
    current_version: Mapped[int] = mapped_column(Integer, default=1, comment="生效的定义版本。")
    lock_version: Mapped[int] = mapped_column(
        Integer, default=1, comment="编辑与计划变更的并发版本。"
    )
    enabled: Mapped[bool] = mapped_column(Boolean, default=False, comment="是否允许按计划入队。")
    daily_at: Mapped[str | None] = mapped_column(
        String(5), comment="每日北京时间 HH:mm；空为手动。"
    )
    next_run_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), comment="下次调度 UTC。"
    )
    last_job_id: Mapped[str | None] = mapped_column(
        ForeignKey("background_jobs.id", ondelete="SET NULL"),
        comment="最后入队的运行，用于防重叠。",
    )
    updated_by_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), comment="最近一次配置操作的管理员。"
    )


class AutomationRevision(IntegerPrimaryKeyMixin, Base):
    __tablename__ = "automation_revisions"
    __table_args__ = (
        UniqueConstraint("workflow_id", "version", name="uq_automation_revision_version"),
        {"comment": "只追加的流程定义；恢复也产生新版本。"},
    )

    workflow_id: Mapped[str] = mapped_column(
        ForeignKey("automation_workflows.id", ondelete="RESTRICT"), comment="所属流程。"
    )
    version: Mapped[int] = mapped_column(Integer, comment="流程内递增版本。")
    definition: Mapped[dict[str, object]] = mapped_column(
        JSON, comment="名称、受控来源、执行节点与连线，不含凭据。"
    )
    created_by_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), comment="创建版本的管理员。"
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AutomationCandidate(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "automation_candidates"
    __table_args__ = (
        ForeignKeyConstraint(
            ["workflow_id", "workflow_version"],
            ["automation_revisions.workflow_id", "automation_revisions.version"],
            name="fk_automation_candidate_revision",
            ondelete="RESTRICT",
        ),
        UniqueConstraint("job_id", "item_key", name="uq_automation_candidate_job_item"),
        Index("ix_automation_candidate_review", "status", "id"),
        Index("ix_automation_candidate_history", "workflow_id", "source", "item_key", "id"),
        CheckConstraint(
            "status IN ('pending','needs_evidence','approved','rejected')",
            name="ck_automation_candidate_status",
        ),
        {"comment": "候选差异及人工结论，复核不会自动应用到业务表。"},
    )

    workflow_id: Mapped[str] = mapped_column(id_column_type(), comment="所属流程。")
    workflow_version: Mapped[int] = mapped_column(Integer, comment="生成时的流程定义版本。")
    job_id: Mapped[str] = mapped_column(
        ForeignKey("background_jobs.id", ondelete="RESTRICT"), comment="对应的队列运行。"
    )
    source: Mapped[str] = mapped_column(String(48), comment="固定来源标识。")
    item_key: Mapped[str] = mapped_column(
        String(512).with_variant(mysql.VARCHAR(512, collation="utf8mb4_bin"), "mysql"),
        comment="来源内的稳定条目标识；路径区分大小写。",
    )
    before_data: Mapped[dict[str, object] | None] = mapped_column(
        JSON(none_as_null=True), comment="上一次已复核基线，首次发现为空。"
    )
    after_data: Mapped[dict[str, object]] = mapped_column(JSON, comment="本次规范化候选内容。")
    status: Mapped[str] = mapped_column(String(24), default="pending")
    version: Mapped[int] = mapped_column(Integer, default=1, comment="复核并发版本。")
    note: Mapped[str] = mapped_column(String(1000), default="", comment="内部复核理由。")
    reviewed_by_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), comment="最后复核的管理员。"
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), comment="复核时间 UTC。"
    )
