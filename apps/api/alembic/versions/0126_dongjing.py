"""什么动静独立四表，不写入任何试读图片或模拟分数。"""

import sqlalchemy as sa
from sqlalchemy.dialects.mysql import DATETIME

from alembic import op

revision = "0126_dongjing"
down_revision = "0124_space_social"
branch_labels = None
depends_on = None


def common():
    """各表独立创建主键和时间列，与项目的数字字符串主键保持一致。"""
    return (
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", DATETIME(fsp=6), nullable=False),
    )


def upgrade() -> None:
    """只创建本栏目表，不变更账号和游戏目录。"""
    op.create_table(
        "dongjing_items",
        *common(),
        sa.Column("issue", sa.Integer, nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("context", sa.Text, nullable=False),
        sa.Column("answer", sa.Text, nullable=False),
        sa.Column("prompt", sa.String(60), nullable=False),
        sa.Column("cut", sa.Integer, nullable=False),
        sa.Column("image_key", sa.String(128), nullable=False),
        sa.Column("source", sa.String(2048), nullable=False),
        sa.Column("attribution", sa.String(160), nullable=False),
        sa.Column("permission", sa.String(500), nullable=False),
        sa.Column("redacted", sa.Boolean, nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("editor_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="SET NULL")),
    )
    op.create_index("ix_dj_public", "dongjing_items", ["status", "issue", "position", "id"])
    op.create_table(
        "dongjing_readers",
        *common(),
        sa.Column(
            "user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True
        ),
        sa.Column("guest_digest", sa.String(64), unique=True),
        sa.Column("claimed_by", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE")),
        sa.Column("badges", sa.JSON, nullable=False),
        sa.Column("wearing", sa.String(24), nullable=False),
        sa.CheckConstraint("(user_id IS NULL) <> (guest_digest IS NULL)", name="ck_dj_identity"),
    )
    op.create_table(
        "dongjing_reactions",
        *common(),
        sa.Column(
            "reader_id",
            sa.BigInteger,
            sa.ForeignKey("dongjing_readers.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "item_id",
            sa.BigInteger,
            sa.ForeignKey("dongjing_items.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("revealed", sa.Boolean, nullable=False),
        sa.Column("favorite", sa.Boolean, nullable=False),
        sa.Column("score", sa.Integer),
        sa.Column("first_score", sa.Integer),
        sa.Column("first_at", DATETIME(fsp=6)),
        sa.UniqueConstraint("reader_id", "item_id", name="uq_dj_reader_item"),
        sa.CheckConstraint(
            "score BETWEEN 1 AND 5 AND first_score BETWEEN 1 AND 5", name="ck_dj_vote"
        ),
    )
    op.create_index("ix_dj_scores", "dongjing_reactions", ["item_id", "score"])
    op.create_index("ix_dj_first", "dongjing_reactions", ["reader_id", "first_at", "id"])
    op.create_table(
        "dongjing_inbox",
        *common(),
        sa.Column("user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column(
            "item_id", sa.BigInteger, sa.ForeignKey("dongjing_items.id", ondelete="SET NULL")
        ),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("source", sa.String(2048), nullable=False),
        sa.Column("note", sa.Text, nullable=False),
        sa.Column("image_key", sa.String(128)),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("reason", sa.String(500), nullable=False),
        sa.Column("reviewer_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="SET NULL")),
    )
    op.create_index("ix_dj_inbox_status", "dongjing_inbox", ["status", "id"])
    op.create_index("ix_dj_owner", "dongjing_inbox", ["user_id", "id"])


def downgrade() -> None:
    """回退会丢失栏目数据，须先备份；不删除媒体文件。"""
    for table in ("dongjing_inbox", "dongjing_reactions", "dongjing_readers", "dongjing_items"):
        op.drop_table(table)
