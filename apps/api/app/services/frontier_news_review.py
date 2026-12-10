"""Frontier news draft preparation and moderation lifecycle."""

from __future__ import annotations

from collections.abc import Awaitable, Callable

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import Settings
from app.core.exceptions import NotFoundError
from app.db.base import utcnow
from app.models.forum import Board
from app.models.moderation import Reviewable
from app.models.news import FrontierNewsAiRun, FrontierNewsItem
from app.models.user import User
from app.schemas.news import (
    FrontierNewsItemResponse,
)
from app.services.frontier_news_editorial import FrontierNewsEditorial
from app.services.moderation import ModerationService

FRONTIER_NEWS_PROMPT_VERSION = "frontier-v1"
OPEN_REVIEW_STATUSES = {"pending", "claimed", "appealed"}
TERMINAL_ITEM_STATUSES = {"published", "rejected", "duplicate"}


class FrontierNewsReview:
    """Manage material and reviewable state in the caller's session."""

    def __init__(
        self,
        session: AsyncSession,
        settings: Settings,
        *,
        require_admin: Callable[[User], None],
        ensure_system_entities: Callable[[], Awaitable[tuple[User, Board]]],
        editorial: FrontierNewsEditorial,
    ) -> None:
        self.session = session
        self.settings = settings
        self._require_admin = require_admin
        self.ensure_system_entities = ensure_system_entities
        self.editorial = editorial

    async def list_items(
        self,
        current_user: User,
        *,
        status: str | None = None,
        limit: int = 50,
    ) -> list[FrontierNewsItemResponse]:
        """Return collected materials for the admin source/material panel."""

        self._require_admin(current_user)
        statement = (
            select(FrontierNewsItem)
            .options(
                selectinload(FrontierNewsItem.source),
                selectinload(FrontierNewsItem.reviewed_by),
            )
            .order_by(desc(FrontierNewsItem.created_at))
            .limit(limit)
        )
        if status and status != "all":
            statement = statement.where(FrontierNewsItem.status == status)
        items = list(await self.session.scalars(statement))
        return [FrontierNewsItemResponse.from_model(item) for item in items]

    async def enrich_item(self, item_id: str, current_user: User) -> FrontierNewsItemResponse:
        """Re-run the AI整理 step for a collected item and enqueue it for review if ready."""

        self._require_admin(current_user)
        item = await self._get_item(item_id)
        await self.enrich_and_queue_item(item)
        await self.session.commit()
        return FrontierNewsItemResponse.from_model(await self._get_item(item_id))

    async def queue_item_for_review(
        self,
        item_id: str,
        current_user: User,
        *,
        note: str | None = None,
    ) -> FrontierNewsItemResponse:
        """Manually send an already-prepared item into the unified reviewables queue."""

        self._require_admin(current_user)
        item = await self._get_item(item_id)
        await self._queue_item_for_review(item, note=note)
        await self.session.commit()
        return FrontierNewsItemResponse.from_model(await self._get_item(item_id))

    async def record_reviewable_decision(
        self,
        reviewable: Reviewable,
        *,
        action: str,
        actor: User,
        note: str | None = None,
    ) -> None:
        """Sync a unified moderation decision back to its frontier news material row."""

        item_id = self._reviewable_item_id(reviewable)
        if not item_id:
            return
        item = await self.session.get(FrontierNewsItem, item_id)
        if not item:
            return
        if action == "approve":
            item.status = "published"
            item.topic_id = reviewable.topic_id
        elif action == "reject":
            item.status = "rejected"
        else:
            return
        item.reviewed_by_id = actor.id
        item.reviewed_at = utcnow()
        item.review_note = note

    async def refresh_reviewable_public_copy(self, reviewable: Reviewable) -> None:
        """Rewrite a frontier reviewable's public draft with the current reader-facing template."""

        item_id = self._reviewable_item_id(reviewable)
        if not item_id:
            return
        item = await self.session.get(FrontierNewsItem, item_id)
        if not item:
            return
        raw_md = self.editorial.build_topic_markdown(item)
        data = dict(reviewable.data or {})
        fields = dict(data.get("fields") or {})
        data["raw_md"] = raw_md
        data["excerpt"] = raw_md[:180]
        fields["raw_md"] = raw_md
        data["fields"] = fields
        reviewable.data = data

    async def enrich_and_queue_item(self, item: FrontierNewsItem) -> None:
        """Apply local AI整理 and enqueue the material into unified moderation when ready."""

        if item.status in TERMINAL_ITEM_STATUSES:
            return
        item.status = "ai_pending"
        run = FrontierNewsAiRun(
            item_id=item.id,
            status="succeeded",
            provider=self.settings.frontier_news_ai_provider,
            model_name=self.settings.frontier_news_ai_model,
            prompt_version=FRONTIER_NEWS_PROMPT_VERSION,
            input_tokens=0,
            output_tokens=0,
            cost_units=0,
            created_at=utcnow(),
        )
        self.session.add(run)
        try:
            draft = self.editorial.local_ai_prepare(item)
        except Exception as exc:
            run.status = "failed"
            run.error = str(exc)[:1000] or type(exc).__name__
            item.status = "failed"
            item.ai_error = run.error
            return
        item.item_type = draft["item_type"]
        item.suggested_tags = draft["tags"]
        item.ai_title_zh = draft["title"]
        item.ai_summary_zh = draft["summary"]
        item.ai_key_points = draft["key_points"]
        item.ai_why_it_matters = draft["why_it_matters"]
        item.ai_risk_flags = draft["risk_flags"]
        item.ai_review_suggestion = draft["review_suggestion"]
        item.ai_model_name = run.model_name
        item.ai_processed_at = utcnow()
        item.ai_error = None
        item.status = "collected"
        if draft["review_suggestion"] != "skip":
            await self._queue_item_for_review(item)

    async def _queue_item_for_review(
        self, item: FrontierNewsItem, *, note: str | None = None
    ) -> None:
        """Create a `queued_topic` reviewable so existing approval publishes the bot topic."""

        bot, board = await self.ensure_system_entities()
        if item.reviewable_id:
            existing = await self.session.get(Reviewable, item.reviewable_id)
            if existing and existing.status in OPEN_REVIEW_STATUSES | {"approved"}:
                item.status = (
                    "review_pending" if existing.status in OPEN_REVIEW_STATUSES else item.status
                )
                return
        if item.score < 20:
            item.ai_review_suggestion = "skip"
            return
        title = (item.ai_title_zh or item.title).strip()[:180]
        raw_md = self.editorial.build_topic_markdown(item, note=note)
        tags = self.editorial.topic_tags(item)
        reviewable = await ModerationService(self.session).create_content_reviewable(
            current_user=bot,
            reviewable_type="queued_topic",
            board=board,
            sanitized_fields={"title": title, "raw_md": raw_md},
            matched_fields=("frontier_news",),
            data={
                "title": title,
                "raw_md": raw_md,
                "tags": tags,
                "pinned": False,
                "featured": False,
                "board_slug": board.slug,
                "frontier_news_item_id": item.id,
                "source_name": item.source.name if item.source else None,
                "source_url": item.canonical_url,
                "original_title": item.title,
                "ai_risk_flags": item.ai_risk_flags,
            },
            source="frontier_news",
            source_summary=f"{self.settings.frontier_news_bot_username}整理：{title}",
        )
        item.reviewable_id = reviewable.id
        item.status = "review_pending"

    async def _get_item(self, item_id: str) -> FrontierNewsItem:
        """Load one material with source/reviewer relationships or raise not found."""

        item = await self.session.scalar(
            select(FrontierNewsItem)
            .options(
                selectinload(FrontierNewsItem.source),
                selectinload(FrontierNewsItem.reviewed_by),
            )
            .where(FrontierNewsItem.id == item_id)
        )
        if not item:
            raise NotFoundError("frontier_news_item_not_found", "Frontier news item not found")
        return item

    def _reviewable_item_id(self, reviewable: Reviewable) -> str | None:
        """Extract the frontier material ID from reviewable private data when present."""

        value = reviewable.data.get("frontier_news_item_id") if reviewable.data else None
        return str(value) if value else None
