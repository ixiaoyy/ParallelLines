"""什么动静：内容、访问主体、每人每题的状态以及投稿与举报。"""

from datetime import datetime

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IntegerPrimaryKeyMixin, TimestampMixin


class DongjingItem(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    """一期由正整数期号和期内顺序组成；草稿和下架内容均不对外可见。"""

    __tablename__ = "dongjing_items"
    __table_args__ = (Index("ix_dj_public", "status", "issue", "position", "id"),)

    issue: Mapped[int]
    position: Mapped[int]
    kind: Mapped[str] = mapped_column(String(16))
    title: Mapped[str] = mapped_column(String(120))
    context: Mapped[str] = mapped_column(Text)
    answer: Mapped[str] = mapped_column(Text)
    prompt: Mapped[str] = mapped_column(String(60))
    cut: Mapped[int]  # 0 为整图；100 为整图后揭晓文字后续。
    image_key: Mapped[str] = mapped_column(String(128))
    source: Mapped[str] = mapped_column(String(2048))
    attribution: Mapped[str] = mapped_column(String(160))
    permission: Mapped[str] = mapped_column(String(500))
    redacted: Mapped[bool]
    status: Mapped[str] = mapped_column(String(16), default="draft")
    editor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


class DongjingReader(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    """账号与本机访客分开，已认领的访客只保留凭据摘要和归属，不再提供访问。"""

    __tablename__ = "dongjing_readers"
    __table_args__ = (
        CheckConstraint("(user_id IS NULL) <> (guest_digest IS NULL)", name="ck_dj_identity"),
    )
    user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True
    )
    guest_digest: Mapped[str | None] = mapped_column(String(64), unique=True)
    claimed_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    badges: Mapped[dict] = mapped_column(JSON, default=dict)
    wearing: Mapped[str] = mapped_column(String(24), default="")


class DongjingReaction(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    """从揭晓、收藏到评分共用一行，改分不覆盖首次反应。"""

    __tablename__ = "dongjing_reactions"
    __table_args__ = (
        UniqueConstraint("reader_id", "item_id", name="uq_dj_reader_item"),
        Index("ix_dj_scores", "item_id", "score"),
        Index("ix_dj_first", "reader_id", "first_at", "id"),
        CheckConstraint("score BETWEEN 1 AND 5 AND first_score BETWEEN 1 AND 5", name="ck_dj_vote"),
    )
    reader_id: Mapped[str] = mapped_column(ForeignKey("dongjing_readers.id", ondelete="CASCADE"))
    item_id: Mapped[str] = mapped_column(ForeignKey("dongjing_items.id", ondelete="CASCADE"))
    revealed: Mapped[bool] = mapped_column(default=False)
    favorite: Mapped[bool] = mapped_column(default=False)
    score: Mapped[int | None]
    first_score: Mapped[int | None]
    first_at: Mapped[datetime | None]


class DongjingInbox(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    """登录投稿及举报，待审图片不复用公开图片地址。"""

    __tablename__ = "dongjing_inbox"
    __table_args__ = (
        Index("ix_dj_inbox_status", "status", "id"),
        Index("ix_dj_owner", "user_id", "id"),
    )
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    item_id: Mapped[str | None] = mapped_column(
        ForeignKey("dongjing_items.id", ondelete="SET NULL")
    )
    kind: Mapped[str] = mapped_column(String(16))
    source: Mapped[str] = mapped_column(String(2048))
    note: Mapped[str] = mapped_column(Text)
    image_key: Mapped[str | None] = mapped_column(String(128))
    status: Mapped[str] = mapped_column(String(16), default="pending")
    reason: Mapped[str] = mapped_column(String(500), default="")
    reviewer_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
