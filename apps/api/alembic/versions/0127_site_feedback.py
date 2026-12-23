"""全站私有反馈，不迁移论坛内容或修改既有表。"""

import sqlalchemy as sa

from alembic import op

revision = "0127_site_feedback"
down_revision = "0126_dongjing"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """只创建反馈表、提交防重约束和后台分页索引。"""
    op.create_table(
        "site_feedback",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True, comment="反馈 ID。"),
        sa.Column(
            "submission_id", sa.String(36), nullable=False, comment="单次提交的随机防重标识。"
        ),
        sa.Column("kind", sa.String(16), nullable=False, comment="问题、功能建议或其他。"),
        sa.Column("content", sa.Text, nullable=False, comment="反馈正文。"),
        sa.Column("email", sa.String(254), comment="选填回复邮箱。"),
        sa.Column("page", sa.String(32), comment="自愿附带的页面标识。"),
        sa.Column("image_key", sa.String(128), comment="私有截图存储键。"),
        sa.Column("status", sa.String(16), nullable=False, comment="当前状态。"),
        sa.Column("note", sa.Text, nullable=False, comment="内部处理备注。"),
        sa.Column(
            "handler_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="SET NULL"),
            comment="最后处理管理员。",
        ),
        sa.Column("version", sa.Integer, nullable=False, comment="并发处理版本。"),
        sa.Column("created_at", sa.DateTime, nullable=False, comment="记录创建时间（UTC）。"),
        sa.Column("updated_at", sa.DateTime, nullable=False, comment="记录最后更新时间（UTC）。"),
        sa.UniqueConstraint("submission_id", name="uq_site_feedback_submission"),
        sa.CheckConstraint("kind IN ('bug','suggestion','other')", name="ck_site_feedback_kind"),
        sa.CheckConstraint(
            "status IN ('pending','processing','resolved')", name="ck_site_feedback_status"
        ),
        comment="全站私有意见反馈，仅主站管理员可查看处理。",
    )
    op.create_index("ix_site_feedback_status_id", "site_feedback", ["status", "id"])


def downgrade() -> None:
    """仅在已备份并获准删除反馈时使用；普通应用回退保留表和私有文件。"""
    op.drop_table("site_feedback")
