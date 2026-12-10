"""Daily frontier news candidate selection and atomic publication."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from datetime import date, datetime, timedelta
from typing import Protocol

from sqlalchemy import and_, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import ConflictError
from app.db.base import as_shanghai_datetime, utcnow
from app.models.moderation import AuditLog, Reviewable
from app.models.news import FrontierNewsItem, FrontierNewsSource
from app.models.user import User
from app.services.frontier_news_sources import RETIRED_FRONTIER_SOURCE_KEYS
from app.services.moderation import ModerationService

DAILY_NEWS_MIN_SCORE = 35
DAILY_NEWS_MAX_AGE = timedelta(hours=48)
DAILY_NEWS_AUDIT_ACTION = "daily_frontier_news_published"
DAILY_NEWS_AUDIT_TARGET_TYPE = "daily_frontier_news"


class _CandidateLookup(Protocol):
    def __call__(self, *, now: datetime, lock: bool) -> Awaitable[FrontierNewsItem | None]: ...


class DailyFrontierNewsPublisher:
    """Own the audit lock and approval transaction for a Shanghai publication day."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def publish_daily_candidate(
        self,
        *,
        candidate_lookup: _CandidateLookup,
        ensure_bot_user: Callable[[], Awaitable[User]],
        planned_date: date | None = None,
        dry_run: bool = False,
    ) -> dict[str, object]:
        """Publish at most one fresh source-backed item for one Shanghai calendar day.

        The indexed audit lookup is a locking read in automatic mode. On MySQL,
        that serializes workers on the same absent/present day key, so retries or
        concurrent workers cannot each choose a different topic for that day.
        """

        now = utcnow()
        publish_date = planned_date or as_shanghai_datetime(now).date()
        audit_target_id = publish_date.isoformat()
        audit_statement = select(AuditLog).where(
            AuditLog.action == DAILY_NEWS_AUDIT_ACTION,
            AuditLog.target_type == DAILY_NEWS_AUDIT_TARGET_TYPE,
            AuditLog.target_id == audit_target_id,
        )
        if not dry_run:
            audit_statement = audit_statement.with_for_update()
        existing = await self.session.scalar(audit_statement)
        if existing:
            data = existing.data if isinstance(existing.data, dict) else {}
            result: dict[str, object] = {
                "status": "already_published",
                "publish_date": audit_target_id,
                "item_id": data.get("item_id"),
                "topic_id": data.get("topic_id"),
            }
            if not dry_run:
                await self.session.commit()
            return result

        candidate = await candidate_lookup(now=now, lock=not dry_run)
        if not candidate:
            result = {
                "status": "skipped",
                "reason": "no_fresh_source_backed_candidate",
                "publish_date": audit_target_id,
            }
            if dry_run:
                await self.session.rollback()
            else:
                await self.session.commit()
            return result

        preview: dict[str, object] = {
            "publish_date": audit_target_id,
            "item_id": candidate.id,
            "title": candidate.ai_title_zh or candidate.title,
            "source_name": candidate.source.name,
            "source_url": candidate.canonical_url,
        }
        if dry_run:
            await self.session.rollback()
            return {"status": "planned", **preview}

        if not candidate.reviewable_id or not candidate.reviewable:
            await self.session.rollback()
            raise ConflictError(
                "frontier_news_reviewable_missing",
                "Daily news candidate has no reviewable draft",
            )

        try:
            bot = await ensure_bot_user()
            reviewable = await ModerationService(
                self.session
            ).auto_approve_frontier_news_reviewable(candidate.reviewable_id, bot)
            if not reviewable.topic_id:
                raise ConflictError(
                    "frontier_news_topic_missing",
                    "Daily news approval did not create a topic",
                )
            self.session.add(
                AuditLog(
                    actor_id=bot.id,
                    action=DAILY_NEWS_AUDIT_ACTION,
                    target_type=DAILY_NEWS_AUDIT_TARGET_TYPE,
                    target_id=audit_target_id,
                    board_id=reviewable.board_id,
                    data={
                        "item_id": candidate.id,
                        "reviewable_id": reviewable.id,
                        "topic_id": reviewable.topic_id,
                        "source_name": candidate.source.name,
                        "source_url": candidate.canonical_url,
                    },
                    created_at=utcnow(),
                )
            )
            await self.session.commit()
        except Exception:
            await self.session.rollback()
            raise

        return {
            "status": "published",
            "topic_id": reviewable.topic_id,
            **preview,
        }

    async def select_candidate(
        self,
        *,
        now: datetime,
        lock: bool,
    ) -> FrontierNewsItem | None:
        """Return the highest-scoring recent ready item, breaking ties by recency and ID."""

        cutoff = now - DAILY_NEWS_MAX_AGE
        statement = (
            select(FrontierNewsItem)
            .join(FrontierNewsItem.reviewable)
            .join(FrontierNewsItem.source)
            .options(
                selectinload(FrontierNewsItem.reviewable),
                selectinload(FrontierNewsItem.source),
            )
            .where(
                FrontierNewsItem.status == "review_pending",
                FrontierNewsItem.topic_id.is_(None),
                FrontierNewsItem.reviewable_id.is_not(None),
                FrontierNewsItem.ai_review_suggestion == "ready",
                FrontierNewsItem.score >= DAILY_NEWS_MIN_SCORE,
                Reviewable.status == "pending",
                Reviewable.type == "queued_topic",
                Reviewable.source == "frontier_news",
                Reviewable.topic_id.is_(None),
                FrontierNewsSource.enabled.is_(True),
                FrontierNewsSource.deleted_at.is_(None),
                FrontierNewsSource.key.notin_(RETIRED_FRONTIER_SOURCE_KEYS),
                or_(
                    FrontierNewsItem.published_at >= cutoff,
                    and_(
                        FrontierNewsItem.published_at.is_(None),
                        FrontierNewsItem.created_at >= cutoff,
                    ),
                ),
            )
            .order_by(
                desc(FrontierNewsItem.score),
                desc(func.coalesce(FrontierNewsItem.published_at, FrontierNewsItem.created_at)),
                desc(FrontierNewsItem.id),
            )
            .limit(1)
        )
        if lock:
            statement = statement.with_for_update()
        return await self.session.scalar(statement)
