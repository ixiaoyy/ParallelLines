"""管理中心流程与候选，只新增三张表，不改变既有队列和业务数据。"""

import sqlalchemy as sa
from sqlalchemy.dialects import mysql

from alembic import op

revision = "0129_admin_automation"
down_revision = "0128_private_city"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """先创建流程与不可变版本，再创建关联实际运行的复核记录。无计划、无预置数据。"""
    op.create_table(
        "automation_workflows",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True, comment="流程 ID。"),
        sa.Column("name", sa.String(96), nullable=False, comment="流程名称。"),
        sa.Column("current_version", sa.Integer, nullable=False, comment="生效的定义版本。"),
        sa.Column("lock_version", sa.Integer, nullable=False, comment="编辑及启停并发版本。"),
        sa.Column("enabled", sa.Boolean, nullable=False, comment="是否按计划调度。"),
        sa.Column("daily_at", sa.String(5), comment="每日北京时间 HH:mm；空为手动。"),
        sa.Column("next_run_at", sa.DateTime, comment="下次调度 UTC。"),
        sa.Column(
            "last_job_id",
            sa.BigInteger,
            sa.ForeignKey("background_jobs.id", ondelete="SET NULL"),
            comment="最后入队的运行，用于防重叠。",
        ),
        sa.Column(
            "updated_by_id",
            sa.BigInteger,
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            comment="最近操作的管理员。",
        ),
        sa.Column("created_at", sa.DateTime, nullable=False, comment="创建时间 UTC。"),
        sa.Column("updated_at", sa.DateTime, nullable=False, comment="更新时间 UTC。"),
        sa.UniqueConstraint("name", name="uq_automation_workflow_name"),
        comment="管理员流程与计划，新增及编辑后默认停用。",
    )
    op.create_index(
        "ix_automation_workflow_due", "automation_workflows", ["enabled", "next_run_at", "id"]
    )
    op.create_table(
        "automation_revisions",
        sa.Column(
            "id", sa.BigInteger, primary_key=True, autoincrement=True, comment="版本记录 ID。"
        ),
        sa.Column(
            "workflow_id",
            sa.BigInteger,
            sa.ForeignKey("automation_workflows.id", ondelete="RESTRICT"),
            nullable=False,
            comment="所属流程。",
        ),
        sa.Column("version", sa.Integer, nullable=False, comment="流程内递增版本。"),
        sa.Column("definition", sa.JSON, nullable=False, comment="定义快照；不保存凭据。"),
        sa.Column(
            "created_by_id",
            sa.BigInteger,
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            comment="创建版本的管理员。",
        ),
        sa.Column("created_at", sa.DateTime, nullable=False, comment="创建时间 UTC。"),
        sa.UniqueConstraint("workflow_id", "version", name="uq_automation_revision_version"),
        comment="只追加的流程定义；恢复也产生新版本。",
    )
    op.create_table(
        "automation_candidates",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True, comment="候选 ID。"),
        sa.Column("workflow_id", sa.BigInteger, nullable=False, comment="所属流程。"),
        sa.Column("workflow_version", sa.Integer, nullable=False, comment="生成时的定义版本。"),
        sa.Column(
            "job_id",
            sa.BigInteger,
            sa.ForeignKey("background_jobs.id", ondelete="RESTRICT"),
            nullable=False,
            comment="对应的队列运行。",
        ),
        sa.Column("source", sa.String(48), nullable=False, comment="固定来源标识。"),
        sa.Column(
            "item_key",
            sa.String(512).with_variant(mysql.VARCHAR(512, collation="utf8mb4_bin"), "mysql"),
            nullable=False,
            comment="保留大小写的来源条目标识。",
        ),
        sa.Column("before_data", sa.JSON, comment="已复核基线或空。"),
        sa.Column("after_data", sa.JSON, nullable=False, comment="本次规范化候选内容。"),
        sa.Column("status", sa.String(24), nullable=False, comment="人工复核状态。"),
        sa.Column("version", sa.Integer, nullable=False, comment="复核并发版本。"),
        sa.Column("note", sa.String(1000), nullable=False, comment="内部复核理由。"),
        sa.Column(
            "reviewed_by_id",
            sa.BigInteger,
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            comment="最后复核的管理员。",
        ),
        sa.Column("reviewed_at", sa.DateTime, comment="复核时间 UTC。"),
        sa.Column("created_at", sa.DateTime, nullable=False, comment="创建时间 UTC。"),
        sa.Column("updated_at", sa.DateTime, nullable=False, comment="更新时间 UTC。"),
        sa.ForeignKeyConstraint(
            ["workflow_id", "workflow_version"],
            ["automation_revisions.workflow_id", "automation_revisions.version"],
            name="fk_automation_candidate_revision",
            ondelete="RESTRICT",
        ),
        sa.UniqueConstraint("job_id", "item_key", name="uq_automation_candidate_job_item"),
        sa.CheckConstraint(
            "status IN ('pending','needs_evidence','approved','rejected')",
            name="ck_automation_candidate_status",
        ),
        comment="候选差异及人工结论，复核不会自动应用到业务表。",
    )
    op.create_index("ix_automation_candidate_review", "automation_candidates", ["status", "id"])
    op.create_index(
        "ix_automation_candidate_history",
        "automation_candidates",
        ["workflow_id", "source", "item_key", "id"],
    )


def downgrade() -> None:
    """仅在另获删除数据授权且完成备份后使用；正常应用回退须保留三个表。"""
    op.drop_table("automation_candidates")
    op.drop_table("automation_revisions")
    op.drop_table("automation_workflows")
