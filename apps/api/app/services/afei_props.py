"""阿废房间的生活痕迹物件状态。不新建表，随 growth_state['room_props'] 演进。"""

from datetime import datetime
from typing import cast

from app.db.base import as_utc_datetime
from app.models.afei import AfeiWorld
from app.schemas.afei import AfeiRoomProp, PropKey

PROP_LABELS: dict[PropKey, str] = {
    "desk": "书桌",
    "bookshelf": "书架",
    "badge": "墙上工牌",
    "cat_box": "小橘的纸箱",
    "pot": "面摊汤锅",
    "rent_notice": "欠租催缴条",
    "chair": "椅子",
    "parcel": "门口纸箱",
    "plant": "绿萝",
}

DEFAULT_STATES: dict[PropKey, str] = {
    "desk": "steady",
    "bookshelf": "empty",
    "badge": "none",
    "cat_box": "none",
    "pot": "none",
    "rent_notice": "none",
    "chair": "old",
    "parcel": "none",
    "plant": "shelf",
}

# V0.6 玩家与阿废共同改造写入的状态，不应被只读派生同步逻辑回滚覆盖。
PROTECTED_STATES: dict[PropKey, set[str]] = {
    "desk": {"shimmed"},
    "cat_box": {"blanket"},
    "plant": {"window", "wilted"},
}

EVENT_PROP_MAP: dict[str, PropKey] = {
    "book": "desk",
    "shim_desk": "desk",
    "desk_unshimmed": "desk",
    "hired": "badge",
    "promoted": "badge",
    "laid_off": "badge",
    "cat_3": "cat_box",
    "cat_5": "cat_box",
    "add_blanket": "cat_box",
    "blanket_taken": "cat_box",
    "launch": "pot",
    "closed": "pot",
    "rent": "rent_notice",
    "repay": "rent_notice",
    "chair": "chair",
    "hook_knock_parcel": "parcel",
    "tend_plant": "plant",
    "plant_moved": "plant",
    "plant_wilted": "plant",
}


def prop_key_for_event(event_code: str) -> PropKey | None:
    """将公开事件代码映射到对应房间物件，用于离线回顾与镜头聚焦。"""
    return EVENT_PROP_MAP.get(event_code)


def _stored_props(g: dict) -> dict[str, dict]:
    raw = g.get("room_props")
    return dict(raw) if isinstance(raw, dict) else {}


def set_prop(
    g: dict,
    key: PropKey,
    state: str,
    *,
    event_id: int | None,
    at: datetime,
) -> bool:
    """更新单个物件状态；状态未变且已有事件关联时不重复改写。"""
    props = _stored_props(g)
    current = props.get(key) if isinstance(props.get(key), dict) else None
    cur_state = current.get("state") if current else DEFAULT_STATES[key]
    if cur_state in PROTECTED_STATES.get(key, set()):
        return False
    if cur_state == state:
        if current is None and state == DEFAULT_STATES[key]:
            return False
        if current is not None and (current.get("event_id") is not None or event_id is None):
            return False
    props[key] = {
        "state": state,
        "event_id": event_id,
        "updated_at": as_utc_datetime(at).isoformat(),
    }
    g["room_props"] = props
    return True


def force_set_prop(
    g: dict,
    key: PropKey,
    state: str,
    *,
    event_id: int | None,
    at: datetime,
) -> None:
    """显式写入物件状态（用于玩家共同改造与阿废自主改动），不受保护状态拦截。"""
    props = _stored_props(g)
    props[key] = {
        "state": state,
        "event_id": event_id,
        "updated_at": as_utc_datetime(at).isoformat(),
    }
    g["room_props"] = props


def _derive_states(w: AfeiWorld, g: dict, existing: dict[str, dict]) -> dict[PropKey, str]:
    """根据当前世界状态推导各物件目标形态，不凭空编造未发生的变化。"""
    seen = g.get("seen") if isinstance(g.get("seen"), dict) else {}
    study = int(g.get("study", 0))
    arrears = int(g.get("arrears", 0))
    cat_stage = int(w.story_state.get("cat_stage", 0))
    prev_badge = (existing.get("badge") or {}).get("state", "none")
    prev_pot = (existing.get("pot") or {}).get("state", "none")
    prev_parcel = (existing.get("parcel") or {}).get("state", "none")

    desk = "wobbly" if "book" in seen else "steady"
    bookshelf = "stacked" if study >= 6 else "few" if study >= 1 else "empty"
    if w.occupation not in ("unemployed", "stall"):
        badge = "hanging"
    elif prev_badge in ("hanging", "stored") or int(g.get("shifts", 0)) > 0:
        badge = "stored"
    else:
        badge = "none"

    cat_box = "cozy" if cat_stage >= 5 else "box" if cat_stage >= 3 else "none"

    if w.occupation == "stall":
        pot = "active"
    elif prev_pot in ("active", "dusty"):
        pot = "dusty"
    else:
        pot = "none"

    rent_notice = "posted" if arrears > 0 else "none"
    chair = "secondhand" if "chair" in seen else "old"
    parcel = "doorstep" if ("hook_knock_parcel" in seen or prev_parcel == "doorstep") else "none"
    prev_plant = (existing.get("plant") or {}).get("state", "shelf")
    plant = prev_plant if prev_plant in ("window", "wilted") else "shelf"

    return {
        "desk": desk,
        "bookshelf": bookshelf,
        "badge": badge,
        "cat_box": cat_box,
        "pot": pot,
        "rent_notice": rent_notice,
        "chair": chair,
        "parcel": parcel,
        "plant": plant,
    }


def sync_props(
    w: AfeiWorld,
    g: dict,
    *,
    event_id: int | None = None,
    event_code: str | None = None,
    at: datetime,
) -> list[PropKey]:
    """在事件或状态结算后同步物件状态，返回本次发生变化的物件列表。"""
    existing = _stored_props(g)
    derived = _derive_states(w, g, existing)
    if event_code == "closed":
        derived["pot"] = "dusty"
    elif event_code == "hook_knock_parcel":
        derived["parcel"] = "doorstep"

    preferred = prop_key_for_event(event_code) if event_code else None
    changed: list[PropKey] = []
    for key, target_state in derived.items():
        bound_event = event_id if (preferred is None or preferred == key) else None
        if set_prop(g, key, target_state, event_id=bound_event, at=at):
            changed.append(key)
    return changed


def _parse_dt(raw: object) -> datetime | None:
    if isinstance(raw, datetime):
        return as_utc_datetime(raw)
    if isinstance(raw, str) and raw:
        try:
            return as_utc_datetime(datetime.fromisoformat(raw))
        except ValueError:
            return None
    return None


def project_props(w: AfeiWorld) -> dict[PropKey, AfeiRoomProp]:
    """公开投影当前房间物件；老世界首次读取时自动按真实历史状态补齐。"""
    g = w.growth_state if isinstance(w.growth_state, dict) else {}
    existing = _stored_props(g)
    derived = _derive_states(w, g, existing)
    result: dict[PropKey, AfeiRoomProp] = {}
    for key in PROP_LABELS:
        raw = existing.get(key) if isinstance(existing.get(key), dict) else None
        state = str(raw.get("state")) if raw and raw.get("state") else derived[key]
        if state not in PROTECTED_STATES.get(key, set()):
            state = derived[key] if raw is None else state
        event_id = raw.get("event_id") if raw and isinstance(raw.get("event_id"), int) else None
        updated_at = _parse_dt(raw.get("updated_at")) if raw else None
        result[key] = AfeiRoomProp(
            key=cast(PropKey, key),
            label=PROP_LABELS[key],
            state=state,
            event_id=event_id,
            updated_at=updated_at,
        )
    return result
