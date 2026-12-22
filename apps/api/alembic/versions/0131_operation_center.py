"""原任务排期和受控操作回执。只建两张表，不播种、不搬迁队列。"""

import sqlalchemy as sa

from alembic import op

revision = "0131_operation_center"
down_revision = "0130_afei_private_memory"
branch_labels = None
depends_on = None


def stamps():
    """两个独立表共用主键与时间列，应用按 UTC 写入。"""
    return (
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("task_key", sa.String(64), nullable=False),
    )


def upgrade() -> None:
    """启用前先完成本迁移，不修改原有任务和工作流。"""
    op.create_table(
        "operation_policies",
        *stamps(),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("slots", sa.JSON(), comment="空数组暂停，NULL 未接管。"),
        sa.Column("heartbeat_at", sa.DateTime(timezone=True)),
        sa.Column("observation", sa.JSON(), comment="限定的原生状态摘要。"),
        sa.UniqueConstraint("task_key", name="uq_operation_policy_task"),
        comment="原任务的排期策略和最近一次观测；无记录时遵循原调度。",
    )
    op.create_table(
        "task_operations",
        *stamps(),
        sa.Column(
            "batch", sa.String(80), nullable=False, comment="业务批次或目标版本，不保存命令。"
        ),
        sa.Column("action", sa.String(24), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("requested_by", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("approved_by", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("claimed_at", sa.DateTime(timezone=True)),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
        sa.Column("receipt", sa.JSON(), comment="结果码、条数、版本与运行编号。"),
        sa.UniqueConstraint("task_key", "batch", name="uq_task_operation_batch"),
        comment="一次性操作申请和原执行器回执；同任务同批次不再派发。",
    )
    op.create_index("ix_task_operation_state", "task_operations", ["status", "id"])
    op.create_index("ix_task_operation_latest", "task_operations", ["task_key", "id"])


def downgrade() -> None:
    """仅供显式降级；常规回退保留申请和策略。"""
    op.drop_table("task_operations")
    op.drop_table("operation_policies")
