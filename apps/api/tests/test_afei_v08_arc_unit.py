"""阿废 V0.8-V0.9 纯内存单元测试：熟人圈递进、人生履历与搬家分支。"""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

from app.services.afei_economy import Economy
from app.services.afei_world_arc import MOVE_SUNNY_COST, project_arc, settle_world_arc


class _DummyDB:
    def __init__(self) -> None:
        self.added: list[object] = []

    def add(self, obj: object) -> None:
        self.added.append(obj)


def _make_world(at: datetime, **overrides: object) -> SimpleNamespace:
    base = {
        "id": 1,
        "born_at": at - timedelta(days=10),
        "health": 80,
        "satiety": 70,
        "mood": 65,
        "energy": 75,
        "stress": 30,
        "balance": 36000,
        "occupation": "developer",
        "current_action": "idle",
        "action_started_at": at,
        "action_ends_at": at + timedelta(minutes=20),
        "growth_state": {"epoch": at.date().toordinal() - 9, "next_rent": 15, "seen": {}},
        "story_state": {"cat_stage": 5, "latest_event_id": 50},
        "last_tick_at": at,
        "version": 50,
        "updated_at": at,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def test_savings_and_residence_move_cycle() -> None:
    # 北京时间 10:00 = UTC 02:00
    at = datetime(2026, 12, 21, 2, 0, tzinfo=UTC)
    w = _make_world(at, balance=36000)
    db = _DummyDB()
    eco = Economy(db, w, at, at)
    settle_world_arc(eco)
    w.growth_state = eco.g

    residence, _, chapters = project_arc(w)
    assert residence == "sunny"
    assert w.balance == 36000 - MOVE_SUNNY_COST
    codes = [c.code for c in chapters]
    assert "first_savings" in codes
    assert "moved_sunny" in codes

    # 欠租满两周后搬回老出租屋
    w.growth_state["arrears"] = 14000
    eco2 = Economy(db, w, at + timedelta(days=7), at + timedelta(days=7))
    settle_world_arc(eco2)
    w.growth_state = eco2.g
    residence2, _, chapters2 = project_arc(w)
    assert residence2 == "studio"
    assert any(c.code == "moved_back" for c in chapters2)


def test_contacts_progression_and_projection() -> None:
    # 北京时间 18:00 = UTC 10:00
    at = datetime(2026, 12, 21, 10, 0, tzinfo=UTC)
    w = _make_world(at, balance=5000)
    db = _DummyDB()
    eco = Economy(db, w, at, at)
    eco.rng.randrange = lambda _n: 0  # type: ignore[method-assign]
    settle_world_arc(eco)
    w.growth_state = eco.g

    _, contacts, chapters = project_arc(w)
    assert len(contacts) == 1
    assert contacts[0].stage == 1
    assert any(c.code.startswith("meet_") for c in chapters)
