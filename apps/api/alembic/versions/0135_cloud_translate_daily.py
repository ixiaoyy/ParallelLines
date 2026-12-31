"""Register daily budgets for extension cloud translation."""

import sqlalchemy as sa

from alembic import op

revision = "0135_cloud_translate_daily"
down_revision = "0134_workspace_mini_share"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "cloud_translate_daily_usage",
        sa.Column("day", sa.Date(), primary_key=True, comment="按 UTC 计算的用量归属日期。"),
        sa.Column(
            "engine", sa.String(length=32), primary_key=True,
            comment="云翻译引擎标识，不存厂商凭据。",
        ),
        sa.Column(
            "request_count", sa.BigInteger(), nullable=False, server_default=sa.text("0"),
            comment="已为上游调用登记的请求数，失败不回退。",
        ),
        sa.Column(
            "request_bytes", sa.BigInteger(), nullable=False, server_default=sa.text("0"),
            comment="已登记的原文 UTF-8 字节数，不保存原文。",
        ),
        comment="扩展云翻译 UTC 日用量，仅统计送往各引擎的请求数和原文字节数。",
    )


def downgrade() -> None:
    op.drop_table("cloud_translate_daily_usage")
