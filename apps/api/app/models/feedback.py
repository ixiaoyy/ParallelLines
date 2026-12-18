"""全站反馈与公开版块、游戏投稿隔离；不记录账号、原始地址或文件名。"""

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IntegerPrimaryKeyMixin, TimestampMixin


class SiteFeedback(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "site_feedback"
    __table_args__ = (
        UniqueConstraint("submission_id", name="uq_site_feedback_submission"),
        Index("ix_site_feedback_status_id", "status", "id"),
        CheckConstraint("kind IN ('bug','suggestion','other')", name="ck_site_feedback_kind"),
        CheckConstraint(
            "status IN ('pending','processing','resolved')", name="ck_site_feedback_status"
        ),
        {"comment": "全站私有意见反馈，仅主站管理员可查看处理。"},
    )

    submission_id: Mapped[str] = mapped_column(String(36), comment="单次提交的随机防重标识。")
    kind: Mapped[str] = mapped_column(String(16), comment="问题、功能建议或其他。")
    content: Mapped[str] = mapped_column(Text, comment="反馈正文。")
    email: Mapped[str | None] = mapped_column(String(254), comment="选填回复邮箱。")
    page: Mapped[str | None] = mapped_column(String(32), comment="自愿附带的页面标识。")
    image_key: Mapped[str | None] = mapped_column(String(128), comment="私有截图存储键。")
    status: Mapped[str] = mapped_column(String(16), default="pending")
    note: Mapped[str] = mapped_column(Text, default="", comment="内部处理备注。")
    handler_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), comment="最后处理管理员。"
    )
    version: Mapped[int] = mapped_column(Integer, default=1, comment="并发处理版本。")

    @property
    def has_image(self) -> bool:
        """只向后台清单暴露是否有图，不返回存储键。"""
        return bool(self.image_key)
