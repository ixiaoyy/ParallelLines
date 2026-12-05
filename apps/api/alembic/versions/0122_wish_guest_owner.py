"""允许匿名建树；已有账号树保留原归属、访问码和内容。"""

import sqlalchemy as sa

from alembic import op

revision = "0122_wish_guest_owner"
down_revision = "0121_add_wish_trees"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """匿名树没有账号外键；创建浏览器的摘要唯一，以支持并发建树重试。"""
    op.add_column("wish_trees", sa.Column("guest_owner_digest", sa.String(64), nullable=True))
    op.create_unique_constraint("uq_wish_trees_guest_owner", "wish_trees", ["guest_owner_digest"])
    op.alter_column("wish_trees", "owner_id", existing_type=sa.BigInteger(), nullable=True)


def downgrade() -> None:
    """不能把匿名树强塞给账号或删除；仍有匿名树时保留数据和新结构。"""
    if op.get_bind().scalar(sa.text("SELECT 1 FROM wish_trees WHERE owner_id IS NULL LIMIT 1")):
        raise RuntimeError("仍有匿名许愿树，不可回退树主字段。")
    op.alter_column("wish_trees", "owner_id", existing_type=sa.BigInteger(), nullable=False)
    op.drop_index("uq_wish_trees_guest_owner", table_name="wish_trees")
    op.drop_column("wish_trees", "guest_owner_digest")
