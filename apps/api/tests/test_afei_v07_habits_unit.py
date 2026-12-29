"""阿废 V0.7 纯内存单元测试：慢变量生活习惯漂移与行为影响。"""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

from app.services.afei_economy import Economy
from app.services.afei_habits import (
    adjust_habit,
    apply_habit_weights,
    describe_habits,
    habit_value,
    observe_sleep_rhythm,
)


class _DummyDB:
    def __init__(self) -> None:
        self.added: list[object] = []

    def add(self, obj: object) -> None:
        self.added.append(obj)


def test_sleep_rhythm_and_habit_weights() -> None:
    g: dict = {}
    # 北京时间 00:00 = UTC 16:00，熬夜刷手机累计形成 night_owl
    midnight = datetime(2026, 12, 20, 16, 0, tzinfo=UTC)
    for _ in range(8):
        observe_sleep_rhythm(g, "play", midnight)
    assert habit_value(g, "night_owl") >= 30

    weights = {"sleep": 150.0, "play": 3.0, "idle": 4.0}
    apply_habit_weights(weights, g, hour=23)
    assert weights["play"] > 3.0
    assert weights["sleep"] < 150.0

    # 阅读习惯提升白天学习权重，创业谨慎度压低创业权重
    adjust_habit(g, "reader", 30)
    adjust_habit(g, "startup_caution", 30)
    day_weights = {"study": 10.0, "startup": 4.0}
    apply_habit_weights(day_weights, g, hour=14)
    assert day_weights["study"] > 10.0
    assert day_weights["startup"] < 4.0

    summary = describe_habits(g)
    assert summary is not None
    assert "熬夜" in summary
    assert "主动看书" in summary
    assert "谨慎" in summary


def test_noodle_fatigue_triggers_crave_meal() -> None:
    at = datetime(2026, 12, 21, 4, 0, tzinfo=UTC)
    w = SimpleNamespace(
        id=1,
        born_at=at - timedelta(days=5),
        health=80,
        satiety=40,
        mood=60,
        energy=70,
        stress=30,
        balance=2000,
        occupation="unemployed",
        current_action="eat",
        action_started_at=at,
        action_ends_at=at + timedelta(minutes=15),
        growth_state={
            "epoch": at.date().toordinal() - 3, "next_rent": 8, "habits": {"noodle_fatigue": 24}
        },
        story_state={"cat_stage": 0, "latest_event_id": 10},
        last_tick_at=at,
        version=10,
        updated_at=at,
    )
    db = _DummyDB()
    eco = Economy(db, w, at, at)
    eco._meal()
    w.growth_state = eco.g

    assert habit_value(w.growth_state, "noodle_fatigue") == 0
    assert w.balance == 1200
    assert len(db.added) == 1
    assert db.added[0].event_code == "crave_meal"
