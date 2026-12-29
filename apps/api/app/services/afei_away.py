"""「你不在的时候」缺席简报与房间物件历史回看。纯只读查询，不写库、不推进时间。"""

from datetime import datetime
from typing import cast

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import as_shanghai_datetime, as_utc_datetime, utcnow
from app.models.afei import AfeiEvent, AfeiInteraction, AfeiProgress, AfeiWorld
from app.schemas.afei import (
    AfeiAwayItem,
    AfeiAwaySummary,
    AfeiEntry,
    AfeiLifeRecap,
    AfeiPropEvent,
    DecisionOutcome,
    PropKey,
)
from app.services.afei import get_world
from app.services.afei_economy import JOBS
from app.services.afei_life import ACTION_SHORT, VOTE_LABELS
from app.services.afei_props import DEFAULT_STATES, project_props, prop_key_for_event
from app.services.afei_world_arc import project_arc

QUIET_HOURS = 2.0
AWAY_SCAN_LIMIT = 80
MILESTONE_CODES = frozenset(
    {
        "hired",
        "promoted",
        "laid_off",
        "launch",
        "closed",
        "rent",
        "repay",
        "cat_1",
        "cat_2",
        "cat_3",
        "cat_4",
        "cat_5",
        "book",
        "chair",
        "hook_knock",
        "hook_knock_parcel",
        "interview_wait",
        "rejected",
        "shim_desk",
        "desk_unshimmed",
        "add_blanket",
        "blanket_taken",
        "tend_plant",
        "plant_moved",
        "plant_wilted",
        "first_savings",
        "moved_sunny",
        "moved_back",
        "cat_vet",
        "contact_neighbor_1",
        "contact_clerk_1",
        "contact_landlord_1",
    }
)


def _to_entry(event: AfeiEvent) -> AfeiEntry:
    return AfeiEntry(
        id=event.id,
        action=event.event_code,
        content=event.content,
        effects=event.effects,
        occurred_at=event.occurred_at,
    )


def _normalize_vote(action_type: str) -> str:
    return "study" if action_type == "book" else action_type


def _match_suggestion_echo(
    w: AfeiWorld,
    suggestion: AfeiInteraction | None,
    events_by_id: dict[int, AfeiEvent],
) -> AfeiAwayItem | None:
    """只匹配落在用户建议有效期内的真实决策，绝不伪造因果。"""
    if suggestion is None or suggestion.expires_at is None:
        return None
    start = as_utc_datetime(suggestion.created_at)
    end = as_utc_datetime(suggestion.expires_at)
    vote_key = _normalize_vote(suggestion.action_type)
    raw_log = w.story_state.get("decision_log")
    if not isinstance(raw_log, list):
        return None
    for entry in raw_log:
        if not isinstance(entry, dict):
            continue
        raw_at = entry.get("occurred_at")
        if not isinstance(raw_at, str):
            continue
        try:
            decided_at = as_utc_datetime(datetime.fromisoformat(raw_at))
        except ValueError:
            continue
        if not (start <= decided_at < end):
            continue
        votes = entry.get("votes") if isinstance(entry.get("votes"), list) else []
        if vote_key not in votes:
            continue
        outcome = entry.get("outcome")
        if outcome not in ("followed", "resisted", "interrupted"):
            continue
        event_id = entry.get("event_id") if isinstance(entry.get("event_id"), int) else None
        event = events_by_id.get(event_id) if event_id is not None else None
        action = str(entry.get("action") or "")
        vote_label = VOTE_LABELS.get(vote_key, vote_key)
        act_short = ACTION_SHORT.get(action, action)
        if event is not None:
            content = event.content
        elif outcome == "followed":
            content = f"你上次建议阿废{vote_label}，他真的去{act_short}了。"
        elif outcome == "interrupted":
            content = f"你上次建议阿废{vote_label}，但他被状态打断，先去{act_short}了。"
        else:
            content = f"你上次建议阿废{vote_label}，但他没听，转身去{act_short}了。"
        return AfeiAwayItem(
            kind="suggestion_echo",
            event_id=event_id,
            occurred_at=decided_at,
            content=content,
            outcome=cast(DecisionOutcome, outcome),
            suggested_action=suggestion.action_type,
        )
    return None


def _select_away_items(
    w: AfeiWorld,
    events: list[AfeiEvent],
    suggestion: AfeiInteraction | None,
) -> list[AfeiAwayItem]:
    """三层配额筛选（最多 4 条）：1 条建议回响 + 1-2 条硬变化 + 1 条高光插曲。"""
    events_by_id = {e.id: e for e in events}
    items: list[AfeiAwayItem] = []
    used_ids: set[int] = set()

    echo = _match_suggestion_echo(w, suggestion, events_by_id)
    if echo is not None:
        items.append(echo)
        if echo.event_id is not None:
            used_ids.add(echo.event_id)

    milestones = [
        e
        for e in events
        if e.id not in used_ids
        and (e.event_code in MILESTONE_CODES or prop_key_for_event(e.event_code) is not None)
    ]
    for e in milestones[:2]:
        used_ids.add(e.id)
        items.append(
            AfeiAwayItem(
                kind="milestone",
                event_id=e.id,
                occurred_at=as_utc_datetime(e.occurred_at),
                content=e.content,
                prop_key=prop_key_for_event(e.event_code),
            )
        )

    stories = [e for e in events if e.id not in used_ids and e.event_type == "story"]
    if stories:
        pick = stories[0]
        used_ids.add(pick.id)
        items.append(
            AfeiAwayItem(
                kind="story",
                event_id=pick.id,
                occurred_at=as_utc_datetime(pick.occurred_at),
                content=pick.content,
                prop_key=prop_key_for_event(pick.event_code),
            )
        )

    items.sort(key=lambda item: item.occurred_at)
    return items[:4]


async def away_summary(
    db: AsyncSession,
    uid: str | None,
    since_version: int | None,
) -> AfeiAwaySummary:
    """按上次看到的版本或登录用户末次互动时间生成「你不在的时候」简报。"""
    w = await get_world(db)
    now = utcnow()
    base_version = since_version
    since_at: datetime | None = None
    last_suggestion: AfeiInteraction | None = None

    if uid is not None:
        progress = await db.get(AfeiProgress, uid)
        if progress is not None:
            since_at = as_utc_datetime(progress.last_interaction_at)
        last_suggestion = await db.scalar(
            select(AfeiInteraction)
            .where(
                AfeiInteraction.user_id == uid,
                AfeiInteraction.expires_at.is_not(None),
                AfeiInteraction.id <= w.version,
            )
            .order_by(AfeiInteraction.id.desc())
            .limit(1)
        )
        if base_version is None and last_suggestion is not None:
            base_version = last_suggestion.world_version

    if base_version is not None and base_version >= w.version:
        return AfeiAwaySummary(
            should_show=False,
            since_version=base_version,
            current_version=w.version,
            away_hours=0.0,
            items=[],
        )

    query = select(AfeiEvent).where(AfeiEvent.id <= w.version)
    if base_version is not None:
        query = query.where(AfeiEvent.id > base_version)
    elif since_at is not None:
        query = query.where(AfeiEvent.occurred_at > since_at)
    else:
        return AfeiAwaySummary(
            should_show=False,
            since_version=None,
            current_version=w.version,
            away_hours=0.0,
            items=[],
        )

    events = list(
        (await db.scalars(query.order_by(AfeiEvent.id.desc()).limit(AWAY_SCAN_LIMIT))).all()
    )
    if since_at is None and events:
        since_at = as_utc_datetime(events[-1].occurred_at)
    away_hours = round(max(0.0, (now - since_at).total_seconds() / 3600.0), 1) if since_at else 0.0

    items = _select_away_items(w, events, last_suggestion)
    has_signal = any(item.kind in ("suggestion_echo", "milestone") for item in items)
    should_show = bool(items) and (has_signal or away_hours >= QUIET_HOURS)
    quiet_line = None
    if not should_show and away_hours >= 12.0:
        quiet_line = "你不在的这段时间，阿废最大的成就是把被子从左边翻到了右边。"

    return AfeiAwaySummary(
        should_show=should_show,
        since_version=base_version,
        current_version=w.version,
        away_hours=away_hours,
        items=items if should_show else [],
        quiet_line=quiet_line,
    )


async def prop_event(db: AsyncSession, prop_key: PropKey) -> AfeiPropEvent:
    """返回指定房间物件当前状态及其对应的真实历史日记。"""
    w = await get_world(db)
    props = project_props(w)
    prop = props[prop_key]
    event: AfeiEntry | None = None
    if prop.event_id is not None:
        row = await db.get(AfeiEvent, prop.event_id)
        if row is not None and row.id <= w.version:
            event = _to_entry(row)
    return AfeiPropEvent(prop=prop, event=event)


async def life_recap(db: AsyncSession) -> AfeiLifeRecap:
    """V1.0 公开人生档案：汇总存活天数、住处、物件痕迹、熟人圈与高光里程碑。"""
    w = await get_world(db)
    now = utcnow()
    props = project_props(w)
    residence, contacts, chapters = project_arc(w)
    g = w.growth_state if isinstance(w.growth_state, dict) else {}
    active_count = sum(1 for key, prop in props.items() if prop.state != DEFAULT_STATES[key])
    age_days = (as_shanghai_datetime(now).date() - as_shanghai_datetime(w.born_at).date()).days + 1
    rows = list(
        (
            await db.scalars(
                select(AfeiEvent)
                .where(AfeiEvent.id <= w.version, AfeiEvent.event_code.in_(MILESTONE_CODES))
                .order_by(AfeiEvent.id.desc())
                .limit(8)
            )
        ).all()
    )
    return AfeiLifeRecap(
        age_days=age_days,
        residence=residence,
        occupation=w.occupation,
        job_title=JOBS.get(w.occupation, ("待业", 0))[0],
        balance=w.balance,
        shifts=int(g.get("shifts", 0)),
        study_sessions=int(g.get("study", 0)),
        cat_stage=int(w.story_state.get("cat_stage", 0)),
        active_prop_count=active_count,
        room_props=props,
        contacts=contacts,
        chapters=chapters,
        highlights=[_to_entry(r) for r in rows],
    )
