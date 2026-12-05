from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Date, DateTime, Float, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IntegerPrimaryKeyMixin, TimestampMixin, id_column_type, utcnow


class WishTree(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    """账号或匿名创建浏览器拥有的共享树；访问码不授予管理权。"""

    __tablename__ = "wish_trees"
    __table_args__ = (
        UniqueConstraint("owner_id", name="uq_wish_trees_owner"),
        UniqueConstraint("share_id", name="uq_wish_trees_share"),
        UniqueConstraint("guest_owner_digest", name="uq_wish_trees_guest_owner"),
    )

    owner_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    guest_owner_digest: Mapped[str | None] = mapped_column(String(64))
    share_id: Mapped[str] = mapped_column(String(32))
    title: Mapped[str] = mapped_column(String(60))
    accepting: Mapped[bool] = mapped_column(default=True)


class WishTreeItem(IntegerPrimaryKeyMixin, TimestampMixin, Base):
    """树上的挂件；信件正文由服务端按拆信日投影，照片只列私有存储键。"""

    __tablename__ = "wish_tree_items"
    __table_args__ = (
        UniqueConstraint("tree_id", "visitor_digest", "request_id", name="uq_wish_items_request"),
        Index("ix_wish_items_tree_visible", "tree_id", "removed_at", "id"),
        Index("ix_wish_items_target", "target_id"),
    )

    tree_id: Mapped[str] = mapped_column(ForeignKey("wish_trees.id", ondelete="CASCADE"))
    visitor_digest: Mapped[str] = mapped_column(String(64))
    request_id: Mapped[str] = mapped_column(String(36))
    kind: Mapped[str] = mapped_column(String(12))
    ornament: Mapped[str | None] = mapped_column(String(12))
    x: Mapped[float] = mapped_column(Float)
    y: Mapped[float] = mapped_column(Float)
    z: Mapped[float] = mapped_column(Float)
    text: Mapped[str | None] = mapped_column(String(200))
    opens_on: Mapped[date | None] = mapped_column(Date)
    target_id: Mapped[str | None] = mapped_column(
        ForeignKey("wish_tree_items.id", ondelete="SET NULL"),
    )
    photo_key: Mapped[str | None] = mapped_column(String(160))
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class WishTreeLight(Base):
    """同一访客对同一挂件最多留一束光。"""

    __tablename__ = "wish_tree_lights"

    item_id: Mapped[str] = mapped_column(
        id_column_type(),
        ForeignKey("wish_tree_items.id", ondelete="CASCADE"),
        primary_key=True,
    )
    visitor_digest: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
