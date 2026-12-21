"""全站唯一的阿废；世界版本同时是本阶段的公共事件序号。"""

from datetime import date, datetime

from sqlalchemy import JSON, BigInteger, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class AfeiWorld(Base):
    __tablename__ = "afei_world"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    born_at: Mapped[datetime]
    health: Mapped[int]
    satiety: Mapped[int]
    mood: Mapped[int]
    energy: Mapped[int]
    stress: Mapped[int]
    balance: Mapped[int] = mapped_column(BigInteger, comment="虚拟余额，单位分")
    occupation: Mapped[str] = mapped_column(String(32))
    current_action: Mapped[str] = mapped_column(String(32))
    action_started_at: Mapped[datetime]
    action_ends_at: Mapped[datetime | None]
    growth_state: Mapped[dict] = mapped_column(JSON)
    story_state: Mapped[dict] = mapped_column(JSON)
    last_tick_at: Mapped[datetime]
    version: Mapped[int] = mapped_column(BigInteger)
    updated_at: Mapped[datetime]


class AfeiProgress(Base):
    __tablename__ = "afei_user_progress"

    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, autoincrement=False
    )
    first_interaction_at: Mapped[datetime]
    last_interaction_at: Mapped[datetime]
    quota_date: Mapped[date]
    quota_used: Mapped[int]
    interaction_count: Mapped[int]
    active_days: Mapped[int]
    affinity: Mapped[int]
    private_memory: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    updated_at: Mapped[datetime]


class AfeiInteraction(Base):
    __tablename__ = "afei_interactions"
    __table_args__ = (
        UniqueConstraint("user_id", "request_id", name="uq_afei_request"),
        Index("ix_afei_history", "user_id", "id"),
        Index("ix_afei_recent", "user_id", "action_type", "created_at"),
        Index("ix_afei_expiry", "expires_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    request_id: Mapped[str] = mapped_column(String(36))
    action_type: Mapped[str] = mapped_column(String(32))
    cost: Mapped[int]
    effect: Mapped[dict] = mapped_column(JSON)
    expires_at: Mapped[datetime | None]
    world_version: Mapped[int] = mapped_column(BigInteger)
    created_at: Mapped[datetime]


class AfeiEvent(Base):
    __tablename__ = "afei_events"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    event_key: Mapped[str] = mapped_column(String(64), unique=True)
    event_type: Mapped[str] = mapped_column(String(32))
    event_code: Mapped[str] = mapped_column(String(32))
    content: Mapped[str] = mapped_column(String(180))
    effects: Mapped[dict] = mapped_column(JSON)
    occurred_at: Mapped[datetime]
    created_at: Mapped[datetime]
