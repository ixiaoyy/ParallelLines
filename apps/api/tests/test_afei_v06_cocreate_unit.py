"""阿废 V0.6 纯内存单元测试：玩家共同改造物件与阿废自主拆台/使用。"""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

from app.services.afei_economy import Economy
from app.services.afei_props import force_set_prop, project_props, sync_props


class _DummyDB:
    def __init__(self) -> None:
        self.added: list[object] = []

    def add(self, obj: object) -> None:
        self.added.append(obj)


def _make_world(at: datetime, **overrides: object) -> SimpleNamespace:
    base = {
        "id": 1,
        "born_at": at - timedelta(days=6),
        "health": 80,
        "satiety": 70,
        "mood": 65,
        "energy": 75,
        "stress": 30,
        "balance": 12000,
        "occupation": "unemployed",
        "current_action": "idle",
        "action_started_at": at,
        "action_ends_at": at + timedelta(minutes=20),
        "growth_state": {"epoch": at.date().toordinal() - 4, "next_rent": 8, "seen": {"book": 2}},
        "story_state": {"cat_stage": 5, "latest_event_id": 20},
        "last_tick_at": at,
        "version": 20,
        "updated_at": at,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def test_player_cocreate_and_sync_preserves_state() -> None:
    at = datetime(2026, 12, 21, 7, 0, tzinfo=UTC)
    w = _make_world(at)
    force_set_prop(w.growth_state, "desk", "shimmed", event_id=21, at=at)
    force_set_prop(w.growth_state, "cat_box", "blanket", event_id=22, at=at)
    force_set_prop(w.growth_state, "plant", "window", event_id=23, at=at)

    # 常规同步不得把玩家改好的状态重置掉
    sync_props(w, w.growth_state, event_id=24, at=at)
    props = project_props(w)
    assert props["desk"].state == "shimmed"
    assert props["cat_box"].state == "blanket"
    assert props["plant"].state == "window"


def test_afei_autonomous_room_reaction_undoes_prop() -> None:
    # 北京时间 15:00 = UTC 07:00
    at = datetime(2026, 12, 21, 7, 0, tzinfo=UTC)
    w = _make_world(at)
    force_set_prop(w.growth_state, "desk", "shimmed", event_id=21, at=at)

    db = _DummyDB()
    eco = Economy(db, w, at, at)
    # 固定随机触发，验证阿废自主抽走杂志后桌子恢复 wobbly 并写入日记
    eco.rng.randrange = lambda _n: 0  # type: ignore[method-assign]
    eco._room_reactions()
    w.growth_state = eco.g

    assert project_props(w)["desk"].state == "wobbly"
    assert project_props(w)["desk"].event_id == w.version
    assert len(db.added) == 1
    assert getattr(db.added[0], "event_code") == "desk_unshimmed"

    # 同一天内不再重复触发第二次房间拆台
    eco._room_reactions()
    assert len(db.added) == 1
