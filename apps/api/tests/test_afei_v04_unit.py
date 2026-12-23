"""阿废 V0.4 纯内存单元测试：房间物件状态、决策归因、离线回顾筛选与两日伏笔。"""

from datetime import UTC, datetime, timedelta
from random import Random
from types import SimpleNamespace

from app.services.afei_away import _match_suggestion_echo, _select_away_items
from app.services.afei_economy import Economy
from app.services.afei_life import _attribute_decision
from app.services.afei_props import project_props, set_prop, sync_props


class _DummyDB:
    def __init__(self) -> None:
        self.added: list[object] = []

    def add(self, obj: object) -> None:
        self.added.append(obj)


def _make_world(**overrides: object) -> SimpleNamespace:
    now = datetime(2026, 12, 20, 12, 0, tzinfo=UTC)
    base = {
        "id": 1,
        "born_at": now - timedelta(days=5),
        "health": 80,
        "satiety": 70,
        "mood": 65,
        "energy": 75,
        "stress": 30,
        "balance": 12000,
        "occupation": "unemployed",
        "current_action": "idle",
        "action_started_at": now,
        "action_ends_at": now + timedelta(minutes=20),
        "growth_state": {"epoch": now.date().toordinal() - 3, "next_rent": 8, "seen": {}},
        "story_state": {"cat_stage": 0, "latest_event_id": 10},
        "last_tick_at": now,
        "version": 10,
        "updated_at": now,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def test_room_props_sync_and_protected_states() -> None:
    at = datetime(2026, 12, 20, 13, 0, tzinfo=UTC)
    w = _make_world(
        occupation="milk_tea",
        growth_state={"seen": {"book": 2, "chair": 3}, "study": 6, "arrears": 500},
        story_state={"cat_stage": 5, "latest_event_id": 42},
    )
    changed = sync_props(w, w.growth_state, event_id=42, event_code="book", at=at)
    assert "desk" in changed
    props = project_props(w)
    assert props["desk"].state == "wobbly"
    assert props["desk"].event_id == 42
    assert props["bookshelf"].state == "stacked"
    assert props["badge"].state == "hanging"
    assert props["cat_box"].state == "cozy"
    assert props["rent_notice"].state == "posted"
    assert props["chair"].state == "secondhand"

    # 模拟 V0.6 玩家垫稳桌子后，普通同步不得覆盖 shimmed 状态。
    w.growth_state["room_props"]["desk"]["state"] = "shimmed"
    assert not set_prop(w.growth_state, "desk", "wobbly", event_id=43, at=at)
    assert project_props(w)["desk"].state == "shimmed"

    # 面摊开张后停业，汤锅应从 active 转为 dusty。
    w.occupation = "stall"
    sync_props(w, w.growth_state, event_id=50, event_code="launch", at=at)
    assert project_props(w)["pot"].state == "active"
    w.occupation = "unemployed"
    sync_props(w, w.growth_state, event_id=55, event_code="closed", at=at)
    assert project_props(w)["pot"].state == "dusty"
    assert project_props(w)["pot"].event_id == 55


def test_decision_attribution_honest_causation() -> None:
    rng = Random(42)
    w = _make_world(satiety=10, stress=50)

    # 无投票时不编造听劝或反骨。
    assert _attribute_decision(w, "sleep", None, {}, rng) == (None, None, "")

    # 生存底线打断建议 -> interrupted。
    outcome, top, prefix = _attribute_decision(w, "eat", "eat", {"study": 3}, rng)
    assert outcome == "interrupted"
    assert top == "study"
    assert "学习" in prefix

    # 未执行建议 -> resisted。
    outcome, top, prefix = _attribute_decision(w, "sleep", None, {"work": 2}, rng)
    assert outcome == "resisted"
    assert top == "work"
    assert "找工作" in prefix

    # 顺应建议 -> followed。
    outcome, top, prefix = _attribute_decision(w, "study", None, {"study": 2}, rng)
    assert outcome == "followed"
    assert top == "study"
    assert prefix


def test_away_selection_and_truthful_suggestion_echo() -> None:
    base = datetime(2026, 12, 20, 10, 0, tzinfo=UTC)
    w = _make_world(
        version=30,
        story_state={
            "cat_stage": 3,
            "decision_log": [
                {
                    "event_id": 25,
                    "action": "sleep",
                    "outcome": "resisted",
                    "top_vote": "study",
                    "votes": ["study"],
                    "occurred_at": (base + timedelta(minutes=10)).isoformat(),
                }
            ],
        },
    )
    events = [
        SimpleNamespace(
            id=29,
            event_type="story",
            event_code="phone",
            content="手机砸脸。面容解锁成功。",
            effects={"mood": -3},
            occurred_at=base + timedelta(hours=3),
        ),
        SimpleNamespace(
            id=28,
            event_type="story",
            event_code="cat_3",
            content="给小橘铺了个纸箱。没打算养，真的。",
            effects={"mood": 5},
            occurred_at=base + timedelta(hours=2),
        ),
        SimpleNamespace(
            id=27,
            event_type="story",
            event_code="hired",
            content="面试通过！新职业：奶茶店员工。",
            effects={"mood": 8},
            occurred_at=base + timedelta(hours=1),
        ),
        SimpleNamespace(
            id=25,
            event_type="life",
            event_code="life:sleep",
            content="那么多人劝我学习，压力有点大，先睡一觉压压惊。五分钟。就再睡五分钟。",
            effects={},
            occurred_at=base + timedelta(minutes=10),
        ),
    ]
    valid_suggestion = SimpleNamespace(
        action_type="book",
        created_at=base,
        expires_at=base + timedelta(minutes=30),
    )
    items = _select_away_items(w, events, valid_suggestion)
    assert len(items) == 4
    kinds = [i.kind for i in items]
    assert kinds.count("suggestion_echo") == 1
    assert kinds.count("milestone") == 2
    assert kinds.count("story") == 1
    echo = next(i for i in items if i.kind == "suggestion_echo")
    assert echo.outcome == "resisted"
    assert echo.event_id == 25
    milestone_props = {i.prop_key for i in items if i.kind == "milestone"}
    assert milestone_props == {"badge", "cat_box"}

    # 超出有效期的建议不得伪造回响。
    expired_suggestion = SimpleNamespace(
        action_type="book",
        created_at=base - timedelta(hours=2),
        expires_at=base - timedelta(hours=1, minutes=30),
    )
    assert _match_suggestion_echo(w, expired_suggestion, {e.id: e for e in events}) is None


def test_two_day_knock_parcel_hook_resolution() -> None:
    db = _DummyDB()
    # 设次日北京时间 10:00（UTC 02:00）
    next_morning = datetime(2026, 12, 21, 2, 0, tzinfo=UTC)
    w = _make_world(
        growth_state={
            "epoch": datetime(2026, 12, 18, 2, 0, tzinfo=UTC).date().toordinal(),
            "next_rent": 8,
            "seen": {},
            "pending_hook": {"code": "knock_parcel", "day": 4},
        }
    )
    eco = Economy(db, w, next_morning, next_morning)
    eco._hooks()
    w.growth_state = eco.g
    assert "pending_hook" not in w.growth_state
    assert "hook_knock_parcel" in w.growth_state["seen"]
    assert project_props(w)["parcel"].state == "doorstep"
    assert project_props(w)["parcel"].event_id == w.version
