"""为圈子动态绑定照片并独立保存文字评论；不转换已有照片链接。"""

import sqlalchemy as sa

from alembic import op

revision = "0124_space_social"
down_revision = "0123_add_chinese_browser_games"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """已有上传归属不变；空间图片只通过新的可空关联绑定，绝不借用帖子 ID。"""
    op.add_column(
        "uploads",
        sa.Column(
            "space_journal_id", sa.BigInteger(), nullable=True, comment="归属的空间记录 ID。"
        ),
    )
    op.create_index("ix_uploads_space_journal_id", "uploads", ["space_journal_id"])
    op.create_foreign_key(
        "fk_uploads_space_journal_id",
        "uploads",
        "space_journal_entries",
        ["space_journal_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_table(
        "space_journal_comments",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("entry_id", sa.BigInteger(), nullable=False, comment="被评论的空间记录 ID。"),
        sa.Column("user_id", sa.BigInteger(), nullable=False, comment="评论作者 ID。"),
        sa.Column("content", sa.String(500), nullable=False, comment="纯文本评论正文。"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["entry_id"], ["space_journal_entries.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        comment="圈子动态下的文字评论，可见范围跟随所属动态。",
    )
    op.create_index(
        "ix_space_journal_comments_entry_id_id", "space_journal_comments", ["entry_id", "id"]
    )


def downgrade() -> None:
    """只有没有新业务数据时才允许撤销结构，正常应用回退保留评论及照片归属。"""
    connection = op.get_bind()
    if connection.scalar(sa.text("SELECT 1 FROM space_journal_comments LIMIT 1")):
        raise RuntimeError("已有动态评论，不可删除评论表。")
    if connection.scalar(
        sa.text("SELECT 1 FROM uploads WHERE space_journal_id IS NOT NULL LIMIT 1")
    ):
        raise RuntimeError("已有动态照片，不可移除照片归属。")
    op.drop_table("space_journal_comments")
    op.drop_constraint("fk_uploads_space_journal_id", "uploads", type_="foreignkey")
    op.drop_index("ix_uploads_space_journal_id", table_name="uploads")
    op.drop_column("uploads", "space_journal_id")
