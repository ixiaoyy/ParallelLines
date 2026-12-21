"""为 afei_user_progress 增加用户可控私人记忆字段（可空 JSON，不影响既有记录）。"""

import sqlalchemy as sa

from alembic import op

revision = "0130_afei_private_memory"
down_revision = "0129_admin_automation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "afei_user_progress",
        sa.Column("private_memory", sa.JSON, nullable=True, comment="用户可控私人记忆（称呼与备注）"),
    )


def downgrade() -> None:
    op.drop_column("afei_user_progress", "private_memory")
