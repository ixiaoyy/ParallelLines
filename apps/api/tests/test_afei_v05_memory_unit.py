"""阿废 V0.5 纯内存单元测试：用户真实印象汇总与个性化对话触发。"""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

from app.schemas.afei_chat import AfeiChatSource
from app.services.afei_memory import build_impression
from app.services.afei_voice import simulate_reply


def test_build_impression_roles_and_night_owl() -> None:
    now = datetime(2026, 12, 21, 8, 0, tzinfo=UTC)
    # 凌晨 2:30 北京时间 = 18:30 UTC
    night_1 = datetime(2026, 12, 18, 18, 30, tzinfo=UTC)
    night_2 = datetime(2026, 12, 19, 19, 10, tzinfo=UTC)
    progress = SimpleNamespace(
        interaction_count=4,
        active_days=3,
        last_interaction_at=now - timedelta(days=2),
    )
    rows = [
        SimpleNamespace(action_type="work", created_at=night_1),
        SimpleNamespace(action_type="study", created_at=night_2),
        SimpleNamespace(action_type="book", created_at=now - timedelta(days=2)),
        SimpleNamespace(action_type="startup", created_at=now - timedelta(days=3)),
    ]
    imp = build_impression(progress, rows, now)
    assert imp.dominant_role == "nagger"
    assert imp.night_owl is True
    assert imp.startup_supporter is True
    assert imp.book_giver is True
    assert imp.away_days == 2
    assert imp.summary_line is not None
    assert "催阿废找工作或学习" in imp.summary_line
    assert "凌晨" in imp.summary_line


def test_simulate_reply_long_away_and_feeder() -> None:
    now = datetime(2026, 12, 21, 8, 0, tzinfo=UTC)
    source = AfeiChatSource(kind="participation", description="给阿废送了泡面", occurred_at=now)

    # 久别 20 天触发专属重逢台词
    long_away = build_impression(
        SimpleNamespace(
            interaction_count=3,
            active_days=2,
            last_interaction_at=now - timedelta(days=20),
        ),
        [SimpleNamespace(action_type="feed_noodles", created_at=now - timedelta(days=20))],
        now,
    )
    reply = simulate_reply(
        "casual",
        source,
        cat_stage=2,
        occupation="unemployed",
        action="idle",
        participation="feed_noodles",
        followup=False,
        impression=long_away,
    )
    assert "20 天" in reply.text

    # 高频投喂党在 personal 话题下触发专属调侃
    feeder = build_impression(
        SimpleNamespace(
            interaction_count=3,
            active_days=2,
            last_interaction_at=now - timedelta(days=1),
        ),
        [
            SimpleNamespace(action_type="feed_noodles", created_at=now - timedelta(days=1)),
            SimpleNamespace(action_type="feast", created_at=now - timedelta(days=2)),
        ],
        now,
    )
    reply_feeder = simulate_reply(
        "personal",
        source,
        cat_stage=2,
        occupation="unemployed",
        action="idle",
        participation="feed_noodles",
        followup=False,
        impression=feeder,
    )
    assert "空手" in reply_feeder.text

    # 隐私边界仍严格拒绝透露他人信息
    privacy_reply = simulate_reply(
        "privacy",
        None,
        cat_stage=2,
        occupation="unemployed",
        action="idle",
        participation=None,
        followup=False,
        impression=feeder,
    )
    assert "别人的悄悄话不归我转述" in privacy_reply.text


def test_private_memory_nickname_and_note() -> None:
    now = datetime(2026, 12, 21, 8, 0, tzinfo=UTC)
    source = AfeiChatSource(kind="participation", description="给阿废送了泡面", occurred_at=now)
    progress = SimpleNamespace(
        interaction_count=2,
        active_days=2,
        last_interaction_at=now - timedelta(days=1),
        private_memory={"nickname": "  老陈  ", "note": "家里也有一只橘猫"},
    )
    rows = [
        SimpleNamespace(action_type="feed_noodles", created_at=now - timedelta(days=1)),
        SimpleNamespace(action_type="feed_fruit", created_at=now - timedelta(days=2)),
    ]
    imp = build_impression(progress, rows, now)
    assert imp.nickname == "老陈"
    assert imp.note == "家里也有一只橘猫"
    assert imp.summary_line is not None
    assert "老陈" in imp.summary_line
    assert "橘猫" in imp.summary_line

    reply = simulate_reply(
        "personal",
        source,
        cat_stage=5,
        occupation="milk_tea",
        action="idle",
        participation="feed_noodles",
        followup=False,
        impression=imp,
    )
    assert reply.text.startswith("老陈，")
