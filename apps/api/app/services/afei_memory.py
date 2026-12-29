"""V0.5 用户印象记忆：仅按当前登录用户的真实参与记录归纳印象，不跨账号泄露。"""

from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import as_shanghai_datetime, as_utc_datetime, utcnow
from app.models.afei import AfeiInteraction, AfeiProgress
from app.schemas.afei import AfeiPrivateMemory, AfeiPrivateMemoryUpdate

ImpressionRole = Literal["feeder", "nagger", "entrepreneur", "playmate"]

MEMORY_SCAN_LIMIT = 60
LONG_AWAY_DAYS = 14
FEED_ACTIONS = frozenset({"feed_noodles", "feed_fruit", "feast"})
NAG_ACTIONS = frozenset({"work", "study", "book"})
PLAY_ACTIONS = frozenset({"play", "encourage", "sleep", "exercise"})


@dataclass(frozen=True, slots=True)
class UserImpression:
    """阿废眼里的当前用户画像，全部字段来自真实库表记录。"""

    total_interactions: int
    active_days: int
    away_days: int
    dominant_role: ImpressionRole | None
    night_owl: bool
    startup_supporter: bool
    book_giver: bool
    nickname: str | None = None
    note: str | None = None
    summary_line: str | None = None


def _clean_text(value: str | None, limit: int) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(value.strip().split())
    return cleaned[:limit] if cleaned else None


def _parse_private_memory(
    progress: AfeiProgress | None
) -> tuple[str | None, str | None, datetime | None]:
    raw = getattr(progress, "private_memory", None) if progress is not None else None
    if not isinstance(raw, dict):
        return None, None, None
    nickname = _clean_text(
        raw.get("nickname") if isinstance(raw.get("nickname"), str) else None, 20
    )
    note = _clean_text(raw.get("note") if isinstance(raw.get("note"), str) else None, 120)
    updated_at: datetime | None = None
    raw_at = raw.get("updated_at")
    if isinstance(raw_at, str) and raw_at:
        try:
            updated_at = as_utc_datetime(datetime.fromisoformat(raw_at))
        except ValueError:
            updated_at = None
    return nickname, note, updated_at


def build_impression(
    progress: AfeiProgress | None,
    interactions: list[AfeiInteraction],
    now: datetime,
) -> UserImpression:
    """纯函数汇总当前用户的真实行为印象，便于单元测试与离线复用。"""
    total = progress.interaction_count if progress is not None else len(interactions)
    active_days = progress.active_days if progress is not None else 0
    away_days = 0
    if progress is not None and progress.last_interaction_at is not None:
        delta = as_utc_datetime(now) - as_utc_datetime(progress.last_interaction_at)
        away_days = max(0, delta.days)

    counts = Counter(row.action_type for row in interactions)
    feed_count = sum(counts[k] for k in FEED_ACTIONS)
    nag_count = sum(counts[k] for k in NAG_ACTIONS)
    play_count = sum(counts[k] for k in PLAY_ACTIONS)
    startup_count = counts["startup"]
    book_count = counts["book"]

    night_hits = sum(
        1 for row in interactions if 0 <= as_shanghai_datetime(row.created_at).hour < 5
    )
    night_owl = night_hits >= 2
    startup_supporter = startup_count >= 1
    book_giver = book_count >= 1

    role: ImpressionRole | None = None
    if startup_count >= 2:
        role = "entrepreneur"
    else:
        buckets: list[tuple[int, ImpressionRole]] = [
            (feed_count, "feeder"),
            (nag_count, "nagger"),
            (play_count, "playmate"),
        ]
        top_count, top_role = max(buckets, key=lambda item: item[0])
        if top_count >= 2:
            role = top_role

    nickname, note, _ = _parse_private_memory(progress)
    parts: list[str] = []
    if nickname:
        parts.append(f"这位访客允许你称呼TA为「{nickname}」")
    if note:
        parts.append(f"TA 主动分享的个人备注：{note}")
    if total > 0:
        parts.append(f"这位访客累计互动 {total} 次、活跃 {active_days} 天")
    if away_days >= LONG_AWAY_DAYS:
        parts.append(f"已经约 {away_days} 天没来互动")
    if role == "feeder":
        parts.append("平时最常投喂阿废")
    elif role == "nagger":
        parts.append("平时最常催阿废找工作或学习")
    elif role == "entrepreneur":
        parts.append("多次鼓动阿废创业开面摊")
    elif role == "playmate":
        parts.append("平时多是陪玩或劝阿废休息")
    if startup_supporter and role != "entrepreneur":
        parts.append("曾鼓励过阿废创业")
    if book_giver:
        parts.append("送过阿废书")
    if night_owl:
        parts.append("经常在凌晨 0 点到 5 点来看阿废")

    summary = "；".join(parts) + "。" if parts else None
    return UserImpression(
        total_interactions=total,
        active_days=active_days,
        away_days=away_days,
        dominant_role=role,
        night_owl=night_owl,
        startup_supporter=startup_supporter,
        book_giver=book_giver,
        nickname=nickname,
        note=note,
        summary_line=summary,
    )


async def load_impression(
    db: AsyncSession,
    uid: str,
    version: int,
    now: datetime,
) -> UserImpression:
    """只读取当前登录用户的进度与最近 60 条互动，不扫描其他账号。"""
    progress = await db.get(AfeiProgress, uid)
    rows = list(
        (
            await db.scalars(
                select(AfeiInteraction)
                .where(AfeiInteraction.user_id == uid, AfeiInteraction.id <= version)
                .order_by(AfeiInteraction.id.desc())
                .limit(MEMORY_SCAN_LIMIT)
            )
        ).all()
    )
    return build_impression(progress, rows, now)


async def get_private_memory(
    db: AsyncSession, uid: str, version: int
) -> AfeiPrivateMemory:
    """只读取当前登录用户的可控私人记忆与行为印象。"""
    now = utcnow()
    progress = await db.get(AfeiProgress, uid)
    imp = await load_impression(db, uid, version, now)
    nickname, note, updated_at = _parse_private_memory(progress)
    return AfeiPrivateMemory(
        nickname=nickname,
        note=note,
        updated_at=updated_at,
        impression_summary=imp.summary_line,
    )


async def save_private_memory(
    db: AsyncSession, uid: str, version: int, body: AfeiPrivateMemoryUpdate
) -> AfeiPrivateMemory:
    """保存或更新当前用户的称呼与备注；若两项都清空则清除 private_memory。"""
    now = utcnow().replace(microsecond=0)
    nickname = _clean_text(body.nickname, 20)
    note = _clean_text(body.note, 120)
    progress = await db.get(AfeiProgress, uid, with_for_update=True)
    if progress is None:
        today = as_shanghai_datetime(now).date()
        progress = AfeiProgress(
            user_id=uid,
            first_interaction_at=now,
            last_interaction_at=now,
            quota_date=today,
            quota_used=0,
            interaction_count=0,
            active_days=0,
            affinity=0,
            updated_at=now,
        )
        db.add(progress)
    if nickname is None and note is None:
        progress.private_memory = None
    else:
        progress.private_memory = {
            "nickname": nickname,
            "note": note,
            "updated_at": as_utc_datetime(now).isoformat(),
        }
    progress.updated_at = now
    await db.commit()
    imp = await load_impression(db, uid, version, now)
    return AfeiPrivateMemory(
        nickname=nickname,
        note=note,
        updated_at=now if (nickname or note) else None,
        impression_summary=imp.summary_line,
    )


async def delete_private_memory(
    db: AsyncSession, uid: str, version: int
) -> AfeiPrivateMemory:
    """彻底清除当前用户主动留下的私人记忆。"""
    now = utcnow().replace(microsecond=0)
    progress = await db.get(AfeiProgress, uid, with_for_update=True)
    if progress is not None:
        progress.private_memory = None
        progress.updated_at = now
        await db.commit()
    imp = await load_impression(db, uid, version, now)
    return AfeiPrivateMemory(
        nickname=None,
        note=None,
        updated_at=None,
        impression_summary=imp.summary_line,
    )
