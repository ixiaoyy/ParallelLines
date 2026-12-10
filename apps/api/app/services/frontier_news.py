from __future__ import annotations

import asyncio
import json
import secrets
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import is_admin
from app.core.security import hash_password
from app.db.base import as_utc_datetime, utcnow
from app.models.forum import Board
from app.models.moderation import Reviewable
from app.models.news import FrontierNewsItem, FrontierNewsSource
from app.models.user import User
from app.schemas.news import (
    FrontierNewsCollectResponse,
    FrontierNewsItemResponse,
    FrontierNewsSourceCreateRequest,
    FrontierNewsSourceResponse,
    FrontierNewsSourceUpdateRequest,
)
from app.services.account_commands import build_provisioned_user
from app.services.frontier_news_collection import FrontierNewsCollection
from app.services.frontier_news_editorial import FrontierNewsEditorial
from app.services.frontier_news_editorial import _markdown_label as _markdown_label
from app.services.frontier_news_publication import (
    DAILY_NEWS_AUDIT_ACTION as DAILY_NEWS_AUDIT_ACTION,
)
from app.services.frontier_news_publication import DailyFrontierNewsPublisher
from app.services.frontier_news_review import FrontierNewsReview
from app.services.frontier_news_sources import (
    AI_KEYWORDS as AI_KEYWORDS,
)
from app.services.frontier_news_sources import (
    DEFAULT_FRONTIER_SOURCES as DEFAULT_FRONTIER_SOURCES,
)
from app.services.frontier_news_sources import (
    DEFAULT_REVIEW_BATCH_SIZE as DEFAULT_REVIEW_BATCH_SIZE,
)
from app.services.frontier_news_sources import (
    RETIRED_FRONTIER_SOURCE_KEYS as RETIRED_FRONTIER_SOURCE_KEYS,
)
from app.services.frontier_news_sources import (
    DefaultFrontierSource as DefaultFrontierSource,
)
from app.services.frontier_news_sources import (
    FetchedNewsEntry as FetchedNewsEntry,
)
from app.services.frontier_news_sources import (
    FrontierNewsSourceFetcher,
    _review_batch_size,
)

LEGACY_FRONTIER_NEWS_BOT_EMAIL = "frontier-news-bot@parallellines.local"
HOT_NEWS_BOARD_NAME = "热点资讯"
LEGACY_HOT_NEWS_BOARD_DESCRIPTION = "自动汇集 AI 科技与社会热点，经人工审核后发布。"
HOT_NEWS_BOARD_DESCRIPTION = "自动汇集 AI 科技与社会热点；每日择一发布，并保留原文来源与链接。"


class FrontierNewsService:
    """Entry point for frontier news catalog, collection, review, and publication."""

    def __init__(self, session: AsyncSession, settings: Settings | None = None) -> None:
        """Store the database session and resolved runtime settings for service methods."""

        self.session = session
        self.settings = settings or get_settings()
        self._editorial = FrontierNewsEditorial()

    async def list_sources(self, current_user: User) -> list[FrontierNewsSourceResponse]:
        """Return all configured frontier sources after ensuring system defaults exist."""

        self._require_admin(current_user)
        await self.ensure_system_entities()
        await self.ensure_default_sources()
        await self.session.commit()
        statement = (
            select(FrontierNewsSource)
            .where(
                FrontierNewsSource.deleted_at.is_(None),
                FrontierNewsSource.key.notin_(RETIRED_FRONTIER_SOURCE_KEYS),
            )
            .order_by(FrontierNewsSource.name)
        )
        sources = list(await self.session.scalars(statement))
        return [FrontierNewsSourceResponse.from_model(source) for source in sources]

    async def create_source(
        self,
        payload: FrontierNewsSourceCreateRequest,
        current_user: User,
    ) -> FrontierNewsSourceResponse:
        """Create one administrator-managed white-listed frontier source."""

        self._require_admin(current_user)
        key = payload.key.strip()
        if key in RETIRED_FRONTIER_SOURCE_KEYS:
            raise ValidationError(
                "frontier_source_retired",
                "This frontier news source has been retired for low content quality",
            )
        existing = await self.session.scalar(
            select(FrontierNewsSource).where(FrontierNewsSource.key == key)
        )
        if existing:
            if existing.deleted_at is not None:
                existing.name = payload.name.strip()
                existing.kind = payload.kind
                existing.url = payload.url.strip()
                existing.config = payload.config
                existing.enabled = payload.enabled
                existing.trust_level = payload.trust_level
                existing.fetch_interval_minutes = payload.fetch_interval_minutes
                existing.last_error = None
                existing.deleted_at = None
                await self.session.commit()
                await self.session.refresh(existing)
                return FrontierNewsSourceResponse.from_model(existing)
            raise ConflictError("frontier_source_exists", "Frontier news source already exists")
        source = FrontierNewsSource(
            key=key,
            name=payload.name.strip(),
            kind=payload.kind,
            url=payload.url.strip(),
            config=payload.config,
            enabled=payload.enabled,
            trust_level=payload.trust_level,
            fetch_interval_minutes=payload.fetch_interval_minutes,
        )
        self.session.add(source)
        await self.session.commit()
        await self.session.refresh(source)
        return FrontierNewsSourceResponse.from_model(source)

    async def delete_source(
        self,
        source_id: str,
        current_user: User,
    ) -> FrontierNewsSourceResponse:
        """Soft-delete one source so default source seeding does not recreate it."""

        self._require_admin(current_user)
        source = await self._get_source(source_id)
        source.enabled = False
        source.last_error = None
        source.deleted_at = utcnow()
        await self.session.commit()
        await self.session.refresh(source)
        return FrontierNewsSourceResponse.from_model(source)

    async def update_source(
        self,
        source_id: str,
        payload: FrontierNewsSourceUpdateRequest,
        current_user: User,
    ) -> FrontierNewsSourceResponse:
        """Update source metadata, fetch cadence, config, or enabled state."""

        self._require_admin(current_user)
        source = await self._get_source(source_id)
        if source.key in RETIRED_FRONTIER_SOURCE_KEYS:
            raise ValidationError(
                "frontier_source_retired",
                "This frontier news source has been retired for low content quality",
            )
        if payload.name is not None:
            source.name = payload.name.strip()
        if payload.url is not None:
            source.url = payload.url.strip()
        if payload.config is not None:
            source.config = payload.config
        if payload.enabled is not None:
            source.enabled = payload.enabled
        if payload.trust_level is not None:
            source.trust_level = payload.trust_level
        if payload.fetch_interval_minutes is not None:
            source.fetch_interval_minutes = payload.fetch_interval_minutes
        await self.session.commit()
        await self.session.refresh(source)
        return FrontierNewsSourceResponse.from_model(source)

    async def collect_all_sources(self, current_user: User) -> FrontierNewsCollectResponse:
        """Run an administrator-triggered collection pass for every enabled source."""

        self._require_admin(current_user)
        return await self.collect_due_sources(force=True)

    async def collect_source(
        self,
        source_id: str,
        current_user: User,
    ) -> FrontierNewsCollectResponse:
        """Run an administrator-triggered collection pass for a single source."""

        self._require_admin(current_user)
        await self.ensure_system_entities()
        await self.ensure_default_sources()
        source = await self._get_source(source_id)
        if source.key in RETIRED_FRONTIER_SOURCE_KEYS:
            raise ValidationError(
                "frontier_source_retired",
                "This frontier news source has been retired for low content quality",
            )
        summary = await self._collect_source(source, force=True)
        await self.session.commit()
        return summary

    async def collect_due_sources(self, *, force: bool = False) -> FrontierNewsCollectResponse:
        """Collect enabled sources due for scheduled execution and queue ready drafts."""

        await self.ensure_system_entities()
        await self.ensure_default_sources()
        statement = select(FrontierNewsSource).where(
            FrontierNewsSource.enabled.is_(True),
            FrontierNewsSource.deleted_at.is_(None),
            FrontierNewsSource.key.notin_(RETIRED_FRONTIER_SOURCE_KEYS),
        )
        sources = list(await self.session.scalars(statement.order_by(FrontierNewsSource.name)))
        totals = {
            "source_count": 0,
            "created_count": 0,
            "queued_count": 0,
            "skipped_count": 0,
            "error_count": 0,
        }
        for source in sources:
            if not force and not self._source_due(source):
                continue
            result = await self._collect_source(source, force=force)
            for key in totals:
                totals[key] += getattr(result, key)
        await self.session.commit()
        return FrontierNewsCollectResponse(**totals)

    async def publish_daily_candidate(
        self,
        *,
        planned_date: date | None = None,
        dry_run: bool = False,
    ) -> dict[str, object]:
        """Publish at most one fresh source-backed item for one Shanghai calendar day.

        The indexed audit lookup is a locking read in automatic mode. On MySQL,
        that serializes workers on the same absent/present day key, so retries or
        concurrent workers cannot each choose a different topic for that day.
        """
        return await DailyFrontierNewsPublisher(self.session).publish_daily_candidate(
            candidate_lookup=self._daily_news_candidate,
            ensure_bot_user=self.ensure_bot_user,
            planned_date=planned_date,
            dry_run=dry_run,
        )

    async def _daily_news_candidate(
        self,
        *,
        now: datetime,
        lock: bool,
    ) -> FrontierNewsItem | None:
        """Return the highest-scoring recent ready item, breaking ties by recency and ID."""
        return await DailyFrontierNewsPublisher(self.session).select_candidate(now=now, lock=lock)

    async def list_items(
        self,
        current_user: User,
        *,
        status: str | None = None,
        limit: int = 50,
    ) -> list[FrontierNewsItemResponse]:
        """Return collected materials for the admin source/material panel."""
        return await self._review().list_items(current_user, status=status, limit=limit)

    async def enrich_item(self, item_id: str, current_user: User) -> FrontierNewsItemResponse:
        """Re-run the AI整理 step for a collected item and enqueue it for review if ready."""
        return await self._review().enrich_item(item_id, current_user)

    async def queue_item_for_review(
        self,
        item_id: str,
        current_user: User,
        *,
        note: str | None = None,
    ) -> FrontierNewsItemResponse:
        """Manually send an already-prepared item into the unified reviewables queue."""
        return await self._review().queue_item_for_review(item_id, current_user, note=note)

    async def record_reviewable_decision(
        self,
        reviewable: Reviewable,
        *,
        action: str,
        actor: User,
        note: str | None = None,
    ) -> None:
        """Sync a unified moderation decision back to its frontier news material row."""
        await self._review().record_reviewable_decision(
            reviewable, action=action, actor=actor, note=note
        )

    async def refresh_reviewable_public_copy(self, reviewable: Reviewable) -> None:
        """Rewrite a frontier reviewable's public draft with the current reader-facing template."""
        await self._review().refresh_reviewable_public_copy(reviewable)

    async def ensure_system_entities(self) -> tuple[User, Board]:
        """Ensure the ordinary bot user and frontier board exist for scheduled publishing."""

        bot = await self.ensure_bot_user()
        board = await self.ensure_frontier_board(owner_id=bot.id)
        return bot, board

    async def ensure_bot_user(self) -> User:
        """Create or normalize the ordinary `小小资讯` account without login tokens."""

        username = self.settings.frontier_news_bot_username
        email = self.settings.frontier_news_bot_email
        persona_kind = "automation"
        by_username = await self.session.scalar(select(User).where(User.username == username))
        by_email = await self.session.scalar(select(User).where(User.email == email))
        by_legacy_email = None
        if email != LEGACY_FRONTIER_NEWS_BOT_EMAIL:
            by_legacy_email = await self.session.scalar(
                select(User).where(User.email == LEGACY_FRONTIER_NEWS_BOT_EMAIL)
            )
        matched_ids = {
            str(user.id)
            for user in (by_username, by_email, by_legacy_email)
            if user is not None
        }
        if len(matched_ids) > 1:
            raise ConflictError(
                "frontier_news_bot_conflict",
                "Frontier news bot username and email belong to different users",
            )
        bot = by_username or by_email or by_legacy_email
        if bot is None:
            bot = build_provisioned_user(
                username=username,
                email=email,
                hashed_password=hash_password(secrets.token_urlsafe(48)),
                display_name=username,
                role="user",
                level=0,
                trust_level=0,
                points_balance=0,
                experience_total=0,
                status="active",
                is_persona=True,
                persona_kind=persona_kind,
                two_factor_enabled=False,
                profile_visibility="public",
                show_activity=True,
                interface_theme="system",
                locale="zh-CN",
            )
            self.session.add(bot)
            await self.session.flush()
            return bot
        if bot.email not in {email, LEGACY_FRONTIER_NEWS_BOT_EMAIL}:
            raise ConflictError(
                "frontier_news_bot_conflict",
                "Frontier news bot email is already used by another account",
            )
        if bot.username != username:
            if by_username is not None and by_username.id != bot.id:
                raise ConflictError(
                    "frontier_news_bot_conflict",
                    "Frontier news bot username is already used by another account",
                )
            bot.username = username
        if bot.email != email:
            bot.email = email
        bot.display_name = username
        bot.role = "user"
        bot.status = "active"
        bot.is_persona = True
        if bot.persona_kind is None:
            bot.persona_kind = persona_kind
        bot.level = 0
        bot.trust_level = 0
        return bot

    async def ensure_frontier_board(self, *, owner_id: str | None = None) -> Board:
        """Create the `frontier` board or rename the legacy news board when safe."""

        slug = self.settings.frontier_news_board_slug
        board = await self.session.scalar(select(Board).where(Board.slug == slug))
        if board:
            if board.name in {"前沿快讯", "前沿资讯"}:
                board.name = HOT_NEWS_BOARD_NAME
                board.description = HOT_NEWS_BOARD_DESCRIPTION
            elif (
                board.name == HOT_NEWS_BOARD_NAME
                and board.description == LEGACY_HOT_NEWS_BOARD_DESCRIPTION
            ):
                board.description = HOT_NEWS_BOARD_DESCRIPTION
            return board
        legacy = await self.session.scalar(
            select(Board).where(
                Board.slug == "news",
                Board.name.in_(["前沿快讯", "前沿资讯", HOT_NEWS_BOARD_NAME]),
            )
        )
        if legacy:
            legacy.slug = slug
            legacy.name = HOT_NEWS_BOARD_NAME
            legacy.description = HOT_NEWS_BOARD_DESCRIPTION
            return legacy
        board = Board(
            slug=slug,
            name=HOT_NEWS_BOARD_NAME,
            description=HOT_NEWS_BOARD_DESCRIPTION,
            color="#6366f1",
            owner_id=owner_id,
            visibility="public",
            default_notification_level="normal",
            default_sort="latest",
            topic_count=0,
            post_count=0,
            follower_count=0,
        )
        self.session.add(board)
        await self.session.flush()
        return board

    async def ensure_default_sources(self) -> None:
        """Seed missing default sources while preserving administrator edits."""

        existing_keys = set(await self.session.scalars(select(FrontierNewsSource.key)))
        for spec in DEFAULT_FRONTIER_SOURCES:
            if spec.key in existing_keys:
                continue
            self.session.add(
                FrontierNewsSource(
                    key=spec.key,
                    name=spec.name,
                    kind=spec.kind,
                    url=spec.url,
                    config=spec.config,
                    enabled=True,
                    trust_level=spec.trust_level,
                    fetch_interval_minutes=spec.fetch_interval_minutes,
                )
            )
        await self.session.flush()

    async def _collect_source(
        self,
        source: FrontierNewsSource,
        *,
        force: bool,
    ) -> FrontierNewsCollectResponse:
        """Fetch one source, persist new materials, and queue AI-ready reviewables."""
        del force
        return await FrontierNewsCollection(self.session).collect_source(
            source,
            fetch_entries=self._fetch_source_entries,
            upsert_entry=self._upsert_entry,
            enrich=self._enrich_and_queue_item,
            score_entry=self._score_entry,
            batch_size=self._review_batch_size,
        )

    async def _fetch_source_entries(self, source: FrontierNewsSource) -> list[FetchedNewsEntry]:
        """Dispatch to the fetcher matching the configured source kind."""

        if source.kind == "rss":
            return await self._fetch_rss_entries(source)
        if source.kind == "arxiv":
            return await self._fetch_arxiv_entries(source)
        if source.kind == "hacker_news":
            return await self._fetch_hacker_news_entries(source)
        if source.kind == "github_search":
            return await self._fetch_github_entries(source)
        if source.kind == "xai_news":
            return await self._fetch_xai_news_entries(source)
        if source.kind == "arena_leaderboard":
            return await self._fetch_arena_leaderboard_entries(source)
        if source.kind == "news_html_index":
            return await self._fetch_news_html_index_entries(source)
        raise ValidationError(
            "frontier_source_kind_invalid", "Unsupported frontier news source kind"
        )

    async def _fetch_rss_entries(self, source: FrontierNewsSource) -> list[FetchedNewsEntry]:
        """Fetch and normalize RSS or Atom feed entries."""
        return await self._source_fetcher().fetch_rss_entries(source)

    async def _fetch_xai_news_entries(self, source: FrontierNewsSource) -> list[FetchedNewsEntry]:
        """Fetch xAI's HTML news index and normalize linked announcement pages."""
        return await self._source_fetcher().fetch_xai_news_entries(source)

    async def _fetch_arena_leaderboard_entries(
        self, source: FrontierNewsSource
    ) -> list[FetchedNewsEntry]:
        """Fetch Arena.ai leaderboard rows as benchmark-oriented frontier news entries."""
        return await self._source_fetcher().fetch_arena_leaderboard_entries(source)

    async def _fetch_news_html_index_entries(
        self, source: FrontierNewsSource
    ) -> list[FetchedNewsEntry]:
        """Fetch a trusted news index and normalize article detail pages.

        This generic fetcher is for ordinary media sites that do not expose a
        clean RSS feed for selected hot-news sections. The source config must restrict
        candidate URLs with allowed hosts and path fragments so the collector
        does not crawl an entire news site blindly.
        """
        return await self._source_fetcher().fetch_news_html_index_entries(source)

    async def _fetch_arxiv_entries(self, source: FrontierNewsSource) -> list[FetchedNewsEntry]:
        """Query arXiv Atom API for configured AI categories."""
        return await self._source_fetcher().fetch_arxiv_entries(source)

    async def _fetch_hacker_news_entries(
        self, source: FrontierNewsSource
    ) -> list[FetchedNewsEntry]:
        """Fetch Hacker News top stories and keep AI-related discussions or links."""
        return await self._source_fetcher().fetch_hacker_news_entries(source)

    async def _fetch_github_entries(self, source: FrontierNewsSource) -> list[FetchedNewsEntry]:
        """Fetch recently updated GitHub repositories matching the configured query."""
        return await self._source_fetcher().fetch_github_entries(source)

    async def _upsert_entry(
        self,
        source: FrontierNewsSource,
        entry: FetchedNewsEntry,
    ) -> tuple[FrontierNewsItem, bool]:
        """Insert a new material row unless source/external ID or URL hash already exists."""
        return await FrontierNewsCollection(self.session).persist_entry(
            source, entry, score_entry=self._score_entry
        )

    async def _enrich_and_queue_item(self, item: FrontierNewsItem) -> None:
        """Apply local AI整理 and enqueue the material into unified moderation when ready."""
        await self._review().enrich_and_queue_item(item)

    def _build_topic_markdown(self, item: FrontierNewsItem, *, note: str | None = None) -> str:
        """Render a source-first news card without generic generated commentary."""
        return self._editorial.build_topic_markdown(item, note=note)

    def _image_url(self, item: FrontierNewsItem) -> str:
        """Return a safe source-provided card image URL for the news card.

        Only explicit article/feed image fields are accepted. Avatars, generic
        URLs, and nested fallback links are intentionally ignored so text-only
        sources render left-aligned instead of showing misleading filler images.
        """
        return self._editorial.image_url(item)

    def _topic_tags(self, item: FrontierNewsItem) -> list[str]:
        """Return normalized-looking tag labels while keeping within forum request limits."""
        return self._editorial.topic_tags(item)

    def _score_entry(self, source: FrontierNewsSource, entry: FetchedNewsEntry) -> int:
        """Score relevance from source trust, keyword hits, and metadata completeness."""
        return FrontierNewsCollection(self.session).score_entry(source, entry)

    def _source_due(self, source: FrontierNewsSource) -> bool:
        """Return whether a source should run in the current scheduled bucket."""

        if source.last_checked_at is None:
            return True
        last_checked_at = as_utc_datetime(source.last_checked_at)
        return last_checked_at <= utcnow() - timedelta(minutes=source.fetch_interval_minutes)

    def _classify_item(self, item: FrontierNewsItem, text: str) -> str:
        """Classify material from source kind first, then text keywords for safe fallbacks."""
        return self._editorial.classify_item(item, text)

    def _review_batch_size(self, source: FrontierNewsSource) -> int:
        """Read the per-source count of new reviewables to enqueue during one collect pass."""
        return _review_batch_size(source)

    async def _get_source(
        self,
        source_id: str,
        *,
        include_deleted: bool = False,
    ) -> FrontierNewsSource:
        """Load one source or raise a typed not-found error.

        Key parameter `source_id` is the API ID to load; `include_deleted`
        allows internal callers to inspect soft-deleted rows. Return value is
        the source row. Side effect: reads the database session.
        """

        source = await self.session.get(FrontierNewsSource, source_id)
        if not source or (source.deleted_at is not None and not include_deleted):
            raise NotFoundError("frontier_source_not_found", "Frontier news source not found")
        return source

    async def _read_url(self, url: str) -> str:
        """Read a URL in a thread so scheduled network IO does not block the event loop."""

        timeout = self.settings.frontier_news_request_timeout_seconds
        return await asyncio.to_thread(_read_url_sync, url, timeout)

    async def _read_json(self, url: str) -> Any:
        """Read and decode a JSON URL with the same worker-safe timeout policy."""

        return json.loads(await self._read_url(url))

    def _require_admin(self, current_user: User) -> None:
        """Restrict source/material administration to site admins only."""

        if not is_admin(current_user):
            raise PermissionDeniedError("admin_required", "Administrator access required")

    def _source_fetcher(self) -> FrontierNewsSourceFetcher:
        return FrontierNewsSourceFetcher(self._read_url, self._read_json)

    def _review(self) -> FrontierNewsReview:
        return FrontierNewsReview(
            self.session,
            self.settings,
            require_admin=self._require_admin,
            ensure_system_entities=self.ensure_system_entities,
            editorial=self._editorial,
        )


def _read_url_sync(url: str, timeout: float) -> str:
    """Perform the blocking urllib request with a project user-agent and UTF-8 fallback."""

    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "ParallelLines FrontierNewsBot/0.1 (+https://parallellines.local)",
            "Accept": "application/rss+xml, application/atom+xml, application/json, text/xml, */*",
        },
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        charset = response.headers.get_content_charset() or "utf-8"
        return response.read().decode(charset, errors="replace")
