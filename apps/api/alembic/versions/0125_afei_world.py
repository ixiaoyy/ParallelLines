"""创建阿废公共世界和独立的用户干预账本。"""

from datetime import UTC, datetime

import sqlalchemy as sa

from alembic import op

revision = "0125_afei_world"
down_revision = "0124_space_social"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """仅初始化全站世界，不读取任何浏览器单机存档。"""
    world = op.create_table(
        "afei_world",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=False),
        sa.Column("born_at", sa.DateTime, nullable=False),
        *[
            sa.Column(k, sa.Integer, nullable=False)
            for k in ("health", "satiety", "mood", "energy", "stress")
        ],
        sa.Column("balance", sa.BigInteger, nullable=False, comment="虚拟余额，单位分"),
        sa.Column("occupation", sa.String(32), nullable=False),
        sa.Column("current_action", sa.String(32), nullable=False),
        sa.Column("action_started_at", sa.DateTime, nullable=False),
        sa.Column("action_ends_at", sa.DateTime, nullable=True),
        sa.Column("growth_state", sa.JSON, nullable=False),
        sa.Column("story_state", sa.JSON, nullable=False),
        sa.Column("last_tick_at", sa.DateTime, nullable=False),
        sa.Column("version", sa.BigInteger, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    op.create_table(
        "afei_user_progress",
        sa.Column(
            "user_id",
            sa.BigInteger,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
            autoincrement=False,
        ),
        sa.Column("first_interaction_at", sa.DateTime, nullable=False),
        sa.Column("last_interaction_at", sa.DateTime, nullable=False),
        sa.Column("quota_date", sa.Date, nullable=False),
        *[
            sa.Column(k, sa.Integer, nullable=False)
            for k in ("quota_used", "interaction_count", "active_days", "affinity")
        ],
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    op.create_table(
        "afei_interactions",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=False),
        sa.Column(
            "user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("request_id", sa.String(36), nullable=False),
        sa.Column("action_type", sa.String(32), nullable=False),
        sa.Column("cost", sa.Integer, nullable=False),
        sa.Column("effect", sa.JSON, nullable=False),
        sa.Column("expires_at", sa.DateTime, nullable=True),
        sa.Column("world_version", sa.BigInteger, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.UniqueConstraint("user_id", "request_id", name="uq_afei_request"),
    )
    op.create_index("ix_afei_history", "afei_interactions", ["user_id", "id"])
    op.create_index("ix_afei_recent", "afei_interactions", ["user_id", "action_type", "created_at"])
    op.create_index("ix_afei_expiry", "afei_interactions", ["expires_at"])
    events = op.create_table(
        "afei_events",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=False),
        sa.Column("event_key", sa.String(64), nullable=False, unique=True),
        sa.Column("event_type", sa.String(32), nullable=False),
        sa.Column("event_code", sa.String(32), nullable=False),
        sa.Column("content", sa.String(180), nullable=False),
        sa.Column("effects", sa.JSON, nullable=False),
        sa.Column("occurred_at", sa.DateTime, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False),
    )
    now = datetime.now(UTC).replace(tzinfo=None, microsecond=0)
    op.bulk_insert(
        world,
        [
            dict(
                id=1,
                born_at=now,
                health=80,
                satiety=60,
                mood=65,
                energy=75,
                stress=10,
                balance=5000,
                occupation="unemployed",
                current_action="idle",
                action_started_at=now,
                growth_state={},
                story_state={"cat_stage": 0},
                last_tick_at=now,
                version=1,
                updated_at=now,
            )
        ],
    )
    op.bulk_insert(
        events,
        [
            dict(
                id=1,
                event_key="birth",
                event_type="life",
                event_code="birth",
                content="阿废搬进了出租屋。先躺会儿，再考虑人生。",
                effects={},
                occurred_at=now,
                created_at=now,
            )
        ],
    )


def downgrade() -> None:
    """仅供已备份且确认放弃公共进度时使用；应用回退无需删表。"""
    for table in ("afei_events", "afei_interactions", "afei_user_progress", "afei_world"):
        op.drop_table(table)
