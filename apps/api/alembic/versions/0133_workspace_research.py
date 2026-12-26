"""私人信息订阅：计划及到期索引、版本回执及去重约束。"""

import sqlalchemy as sa

from alembic import op

revision = "0133_workspace_research"
# 扫雷已先发布。保留订阅的完整版本号，后续分享迁移仍引用该标识。
down_revision = "0133_add_minesweeper"
branch_labels = None
depends_on = None


def _stamps():
    return (
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def upgrade() -> None:
    """只创建两张表，不回填历史数据、不启动订阅。"""
    op.create_table(
        "workspace_research_subscriptions",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("repository", sa.String(140), nullable=False),
        sa.Column("revision", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("plan", sa.JSON(), nullable=False),
        sa.Column("next_at", sa.DateTime(timezone=True)),
        sa.Column("usage_month", sa.String(7)),
        sa.Column("checks_used", sa.Integer(), nullable=False),
        sa.Column("latest", sa.JSON(none_as_null=True)),
        *_stamps(),
        sa.UniqueConstraint("user_id", "repository", name="uq_research_owner_repository"),
        sa.CheckConstraint(
            "status IN ('paused','active','cancelled')", name="ck_research_plan_state"
        ),
        sa.CheckConstraint("checks_used BETWEEN 0 AND 31", name="ck_research_usage"),
        mysql_engine="InnoDB", mysql_charset="utf8mb4",
        comment="私有研究订阅计划；不保存邮箱、令牌或发布正文。",
    )
    op.create_index(
        "ix_research_due", "workspace_research_subscriptions", ["status", "next_at", "id"]
    )
    op.create_table(
        "workspace_research_events",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column(
            "subscription_id", sa.BigInteger(),
            sa.ForeignKey("workspace_research_subscriptions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("revision", sa.BigInteger(), nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("checked_at", sa.DateTime(timezone=True)),
        sa.Column("finding", sa.String(24), nullable=False),
        sa.Column("source_issue", sa.String(24)),
        sa.Column("registered_release_id", sa.BigInteger()),
        sa.Column("previous", sa.JSON(none_as_null=True)),
        sa.Column("release", sa.JSON(none_as_null=True)),
        sa.Column("email", sa.String(16), nullable=False),
        sa.Column("email_at", sa.DateTime(timezone=True)),
        *_stamps(),
        sa.UniqueConstraint("subscription_id", "scheduled_at", name="uq_research_slot"),
        sa.UniqueConstraint("subscription_id", "registered_release_id", name="uq_research_release"),
        mysql_engine="InnoDB", mysql_charset="utf8mb4",
        comment="已处理发布及投递尝试的账号私有回执，不保存收件地址。",
    )
    op.create_index(
        "ix_research_history", "workspace_research_events", ["subscription_id", "id"]
    )


def downgrade() -> None:
    """有损回退；须先停调度、处理在途任务并保全计划和回执。"""
    op.drop_table("workspace_research_events")
    op.drop_table("workspace_research_subscriptions")
