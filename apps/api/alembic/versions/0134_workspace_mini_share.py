"""小应用空模板分享及投稿。无实例数据迁移，不启动公开分享。"""

import sqlalchemy as sa

from alembic import op

revision = "0134_workspace_mini_share"
down_revision = "0133_workspace_research"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """只新增一个分享表，链接可用性与目录审核结论分别存放。"""
    op.create_table(
        "workspace_mini_app_shares",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column(
            "author_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("code", sa.String(32), nullable=False),
        sa.Column("request_id", sa.String(36), nullable=False),
        sa.Column("template_version", sa.SmallInteger(), nullable=False),
        sa.Column("config", sa.JSON(), nullable=False),
        sa.Column("state", sa.String(16), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True)),
        sa.Column("reviewed_by", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("code", name="uq_mini_share_code"),
        sa.UniqueConstraint("author_id", "request_id", name="uq_mini_share_request"),
        sa.CheckConstraint(
            "state IN ('unlisted','pending','approved','rejected')", name="ck_mini_share_state"
        ),
        sa.CheckConstraint("template_version >= 1", name="ck_mini_share_version"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        comment="工作台空模板分享、投稿审核及撤回；不含作者实例数据。",
    )
    op.create_index("ix_mini_share_owner", "workspace_mini_app_shares", ["author_id", "id"])
    op.create_index(
        "ix_mini_share_publication", "workspace_mini_app_shares", ["state", "revoked_at", "id"]
    )


def downgrade() -> None:
    """有损：先关闭功能并另行批准备份和移除；不影响本机副本。"""
    op.drop_table("workspace_mini_app_shares")
