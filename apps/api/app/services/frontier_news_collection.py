"""Frontier news deduplication, ranking, and single-source collection."""

from __future__ import annotations

import hashlib
from collections.abc import Awaitable, Callable

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import utcnow
from app.models.news import FrontierNewsItem, FrontierNewsSource
from app.schemas.news import (
    FrontierNewsCollectResponse,
)
from app.services.frontier_news_parsing import (
    _canonicalize_url,
    _url_uses_host,
)
from app.services.frontier_news_sources import FetchedNewsEntry, _keywords

MAJOR_MODEL_RELEASE_SCORE = 100
MAJOR_MODEL_FAMILY_KEYWORDS = (
    "gemini",
    "gpt",
    "claude",
    "grok",
    "llama",
    "gemma",
    "mistral",
    "mixtral",
    "deepseek",
    "qwen",
    "kimi",
    "glm",
    "command r",
    "phi",
)
MAJOR_MODEL_RELEASE_KEYWORDS = (
    "introducing",
    "introduces",
    "announcing",
    "announce",
    "launching",
    "launched",
    "release",
    "released",
    "now available",
    "general availability",
    "preview",
    "正式发布",
    "发布",
    "推出",
    "上线",
    "开放使用",
)
OFFICIAL_AI_LAB_HOSTS = (
    "ai.google.dev",
    "ai.meta.com",
    "anthropic.com",
    "blog.google",
    "cohere.com",
    "deepmind.google",
    "deepseek.com",
    "huggingface.co",
    "mistral.ai",
    "moonshot.cn",
    "openai.com",
    "qwenlm.ai",
    "x.ai",
    "zhipuai.cn",
)


class FrontierNewsCollection:
    """Rank and persist fetched material using the same session as the calling service."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def collect_source(
        self,
        source: FrontierNewsSource,
        *,
        fetch_entries: Callable[[FrontierNewsSource], Awaitable[list[FetchedNewsEntry]]],
        upsert_entry: Callable[
            [FrontierNewsSource, FetchedNewsEntry], Awaitable[tuple[FrontierNewsItem, bool]]
        ],
        enrich: Callable[[FrontierNewsItem], Awaitable[None]],
        score_entry: Callable[[FrontierNewsSource, FetchedNewsEntry], int],
        batch_size: Callable[[FrontierNewsSource], int],
    ) -> FrontierNewsCollectResponse:
        """Fetch one source, persist new materials, and queue AI-ready reviewables."""

        review_batch_size = batch_size(source)
        source_count = 1
        created_count = 0
        queued_count = 0
        skipped_count = 0
        error_count = 0
        try:
            entries = await fetch_entries(source)
        except Exception as exc:
            source.last_error = str(exc)[:1000] or type(exc).__name__
            return FrontierNewsCollectResponse(
                source_count=source_count,
                created_count=0,
                queued_count=0,
                skipped_count=0,
                error_count=1,
            )
        source.last_checked_at = utcnow()
        source.last_error = None
        entries.sort(key=lambda entry: score_entry(source, entry), reverse=True)
        for entry in entries:
            if queued_count >= review_batch_size:
                break
            item, created = await upsert_entry(source, entry)
            if not created:
                skipped_count += 1
                continue
            created_count += 1
            try:
                queued_before = item.reviewable_id
                await enrich(item)
                if item.reviewable_id and item.reviewable_id != queued_before:
                    queued_count += 1
            except Exception as exc:
                item.status = "failed"
                item.ai_error = str(exc)[:1000] or type(exc).__name__
                error_count += 1
        return FrontierNewsCollectResponse(
            source_count=source_count,
            created_count=created_count,
            queued_count=queued_count,
            skipped_count=skipped_count,
            error_count=error_count,
        )

    def score_entry(self, source: FrontierNewsSource, entry: FetchedNewsEntry) -> int:
        """Score relevance from source trust, keyword hits, and metadata completeness."""

        if self._is_major_official_model_release(source, entry):
            return MAJOR_MODEL_RELEASE_SCORE
        text = f"{entry.title} {entry.summary or ''} {entry.url}".lower()
        keyword_hits = sum(1 for keyword in _keywords(source) if keyword.lower() in text)
        score = int(source.trust_level * 0.55) + min(30, keyword_hits * 8)
        if entry.summary:
            score += 8
        if entry.published_at:
            score += 5
        if "github.com" in entry.url:
            score += 5
        return max(0, min(100, score))

    def _is_major_official_model_release(
        self,
        source: FrontierNewsSource,
        entry: FetchedNewsEntry,
    ) -> bool:
        """Return whether an official-lab entry announces a major named model release.

        Key parameters are the configured source and normalized upstream entry.
        The return value is an editorial-priority signal; this method has no side effects.
        """

        if not _url_uses_host(source.url, OFFICIAL_AI_LAB_HOSTS) or not _url_uses_host(
            entry.url,
            OFFICIAL_AI_LAB_HOSTS,
        ):
            return False
        title = entry.title.lower()
        return any(keyword in title for keyword in MAJOR_MODEL_FAMILY_KEYWORDS) and any(
            keyword in title for keyword in MAJOR_MODEL_RELEASE_KEYWORDS
        )

    async def persist_entry(
        self,
        source: FrontierNewsSource,
        entry: FetchedNewsEntry,
        *,
        score_entry: Callable[[FrontierNewsSource, FetchedNewsEntry], int],
    ) -> tuple[FrontierNewsItem, bool]:
        """Insert a new material row unless source/external ID or URL hash already exists."""

        canonical_url = _canonicalize_url(entry.url)
        url_hash = hashlib.sha256(canonical_url.encode("utf-8")).hexdigest()
        existing = await self.session.scalar(
            select(FrontierNewsItem).where(
                or_(
                    FrontierNewsItem.canonical_url_hash == url_hash,
                    (FrontierNewsItem.source_id == source.id)
                    & (FrontierNewsItem.external_id == entry.external_id),
                )
            )
        )
        if existing:
            if (
                self._is_major_official_model_release(source, entry)
                and existing.score < MAJOR_MODEL_RELEASE_SCORE
            ):
                existing.score = MAJOR_MODEL_RELEASE_SCORE
            return existing, False
        raw_payload = dict(entry.raw_payload)
        if entry.image_url:
            raw_payload["image_url"] = entry.image_url
        item = FrontierNewsItem(
            source_id=source.id,
            source=source,
            external_id=entry.external_id[:255],
            canonical_url=canonical_url,
            canonical_url_hash=url_hash,
            title=entry.title[:500],
            summary=entry.summary,
            author_names=entry.author_names[:12],
            published_at=entry.published_at,
            raw_payload=raw_payload,
            item_type="news",
            suggested_tags=[],
            ai_key_points=[],
            ai_risk_flags=[],
            score=score_entry(source, entry),
            status="collected",
        )
        self.session.add(item)
        await self.session.flush()
        return item, True
