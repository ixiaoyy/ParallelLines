"""新增共享许愿树、挂件与送光记录；不更改现有数据。

Revision ID: 0121_add_wish_trees
Revises: 0120_phone_signup_identity
"""

import sqlalchemy as sa

from alembic import op

revision = "0121_add_wish_trees"
down_revision = "0120_phone_signup_identity"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """创建许愿树三张表及树主、分享、请求幂等与读路径索引。"""
    op.create_table(
        "wish_trees",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("owner_id", sa.BigInteger(), nullable=False),
        sa.Column("share_id", sa.String(32), nullable=False),
        sa.Column("title", sa.String(60), nullable=False),
        sa.Column("accepting", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("owner_id", name="uq_wish_trees_owner"),
        sa.UniqueConstraint("share_id", name="uq_wish_trees_share"),
    )
    op.create_table(
        "wish_tree_items",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("tree_id", sa.BigInteger(), nullable=False),
        sa.Column("visitor_digest", sa.String(64), nullable=False),
        sa.Column("request_id", sa.String(36), nullable=False),
        sa.Column("kind", sa.String(12), nullable=False),
        sa.Column("ornament", sa.String(12)),
        sa.Column("x", sa.Float(), nullable=False),
        sa.Column("y", sa.Float(), nullable=False),
        sa.Column("z", sa.Float(), nullable=False),
        sa.Column("text", sa.String(200)),
        sa.Column("opens_on", sa.Date()),
        sa.Column("target_id", sa.BigInteger()),
        sa.Column("photo_key", sa.String(160)),
        sa.Column("removed_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["tree_id"], ["wish_trees.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["target_id"], ["wish_tree_items.id"], ondelete="SET NULL"),
        sa.UniqueConstraint(
            "tree_id", "visitor_digest", "request_id", name="uq_wish_items_request"
        ),
    )
    op.create_index(
        "ix_wish_items_tree_visible", "wish_tree_items", ["tree_id", "removed_at", "id"]
    )
    op.create_index("ix_wish_items_target", "wish_tree_items", ["target_id"])
    op.create_table(
        "wish_tree_lights",
        sa.Column("item_id", sa.BigInteger(), primary_key=True),
        sa.Column("visitor_digest", sa.String(64), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["item_id"], ["wish_tree_items.id"], ondelete="CASCADE"),
    )


def downgrade() -> None:
    """删除阶段新增表；存在许愿树内容时不得用降级替代关闭入口。"""
    op.drop_table("wish_tree_lights")
    op.drop_table("wish_tree_items")
    op.drop_table("wish_trees")
