"""Frontier news feed catalog, source configuration, and entry fetching."""

from __future__ import annotations

import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from app.db.base import utcnow
from app.models.news import FrontierNewsSource
from app.services.frontier_news_parsing import (
    _child_text,
    _clean_text,
    _element_to_dict,
    _entry_image_url,
    _entry_link,
    _extract_arena_leaderboard_rows,
    _extract_news_html_index_urls,
    _extract_xai_news_urls,
    _html_first_date,
    _html_first_paragraph,
    _html_heading,
    _html_image_url,
    _html_meta_content,
    _html_meta_raw_content,
    _local_name,
    _parse_datetime,
    _safe_image_url,
    _safe_payload,
    _strip_news_site_suffix,
)

DEFAULT_REVIEW_BATCH_SIZE = 3
RETIRED_FRONTIER_SOURCE_KEYS = ("caiwen_ai_tech", "caiwen_social_hot")
AI_KEYWORDS = (
    "ai",
    "artificial intelligence",
    "llm",
    "language model",
    "agent",
    "multimodal",
    "xai",
    "grok",
    "imagine",
    "openai",
    "anthropic",
    "claude",
    "gemini",
    "deepmind",
    "sora",
    "veo",
    "runway",
    "kling",
    "seedance",
    "video generation",
    "image-to-video",
    "text-to-video",
    "synchronized audio",
    "sound design",
    "leaderboard",
    "arena",
    "benchmark",
    "eval",
    "transformer",
    "reasoning",
    "rag",
    "生成式",
    "大模型",
    "人工智能",
    "模型",
    "视频生成",
    "图生视频",
    "文生视频",
    "音画同步",
    "排行榜",
    "竞技场",
    "评测",
    "基准",
)

CHINESE_AI_NEWS_KEYWORDS = (
    "AI",
    "人工智能",
    "大模型",
    "生成式",
    "AIGC",
    "智能体",
    "多模态",
    "机器人",
    "算法",
    "AI识别",
    "拍照识别",
    "误判",
    "豆包",
    "DeepSeek",
    "通义",
    "千问",
    "Kimi",
    "文心一言",
    "讯飞星火",
    "腾讯元宝",
    "智谱",
    "月之暗面",
    "OpenAI",
    "Claude",
    "Gemini",
    "Grok",
    "xAI",
    "Sora",
    "Veo",
    "视频生成",
    "图生视频",
    "蘑菇中毒",
    "毒蘑菇",
)


@dataclass(frozen=True)
class DefaultFrontierSource:
    """Default source seed used when the installation has no frontier source rows."""

    key: str
    name: str
    kind: str
    url: str
    config: dict[str, object]
    trust_level: int
    fetch_interval_minutes: int


@dataclass(frozen=True)
class FetchedNewsEntry:
    """Normalized upstream entry returned by RSS/API fetchers before persistence."""

    external_id: str
    title: str
    url: str
    summary: str | None
    author_names: list[str]
    published_at: datetime | None
    raw_payload: dict[str, object]
    image_url: str | None = None


DEFAULT_FRONTIER_SOURCES: tuple[DefaultFrontierSource, ...] = (
    DefaultFrontierSource(
        key="openai_news",
        name="OpenAI 官方资讯",
        kind="rss",
        url="https://openai.com/news/rss.xml",
        config={
            "max_items": 20,
            "review_batch_size": 5,
            "keywords": list(AI_KEYWORDS),
        },
        trust_level=100,
        fetch_interval_minutes=60,
    ),
    DefaultFrontierSource(
        key="arxiv_ai_llm",
        name="arXiv AI / LLM 论文",
        kind="arxiv",
        url="https://export.arxiv.org/api/query",
        config={
            "categories": ["cs.AI", "cs.CL", "cs.LG"],
            "max_items": 12,
            "review_batch_size": DEFAULT_REVIEW_BATCH_SIZE,
            "keywords": list(AI_KEYWORDS),
        },
        trust_level=90,
        fetch_interval_minutes=240,
    ),
    DefaultFrontierSource(
        key="hacker_news_ai",
        name="Hacker News AI 热点",
        kind="hacker_news",
        url="https://hacker-news.firebaseio.com/v0/topstories.json",
        config={
            "max_items": 18,
            "candidate_items": 80,
            "review_batch_size": DEFAULT_REVIEW_BATCH_SIZE,
            "keywords": list(AI_KEYWORDS),
        },
        trust_level=65,
        fetch_interval_minutes=120,
    ),
    DefaultFrontierSource(
        key="github_ai_trending",
        name="GitHub AI 项目动态",
        kind="github_search",
        url="https://api.github.com/search/repositories",
        config={
            "query": "topic:llm stars:>100",
            "sort": "updated",
            "order": "desc",
            "max_items": 15,
            "review_batch_size": DEFAULT_REVIEW_BATCH_SIZE,
            "keywords": list(AI_KEYWORDS),
        },
        trust_level=70,
        fetch_interval_minutes=240,
    ),
    DefaultFrontierSource(
        key="huggingface_blog",
        name="Hugging Face Blog",
        kind="rss",
        url="https://huggingface.co/blog/feed.xml",
        config={
            "max_items": 12,
            "review_batch_size": DEFAULT_REVIEW_BATCH_SIZE,
            "keywords": list(AI_KEYWORDS),
        },
        trust_level=80,
        fetch_interval_minutes=240,
    ),
    DefaultFrontierSource(
        key="google_ai_blog",
        name="Google AI / Gemini 官方博客",
        kind="rss",
        url="https://blog.google/rss/",
        config={
            "max_items": 20,
            "review_batch_size": 5,
            "keywords": list(AI_KEYWORDS),
        },
        trust_level=100,
        fetch_interval_minutes=60,
    ),
    DefaultFrontierSource(
        key="xai_news",
        name="xAI News",
        kind="xai_news",
        url="https://x.ai/news?category=all",
        config={
            "max_items": 12,
            "review_batch_size": 5,
            "keywords": list(AI_KEYWORDS),
        },
        trust_level=95,
        fetch_interval_minutes=60,
    ),
    DefaultFrontierSource(
        key="arena_image_to_video",
        name="Arena.ai Image-to-Video 榜单",
        kind="arena_leaderboard",
        url="https://arena.ai/leaderboard/image-to-video",
        config={
            "max_items": 8,
            "review_batch_size": DEFAULT_REVIEW_BATCH_SIZE,
            "keywords": list(AI_KEYWORDS),
        },
        trust_level=85,
        fetch_interval_minutes=120,
    ),
    DefaultFrontierSource(
        key="eastmoney_ai_tech",
        name="东方财富科技 AI / 产业动态",
        kind="news_html_index",
        url="https://finance.eastmoney.com/a/ckj_1.html",
        config={
            "max_items": 10,
            "candidate_links": 36,
            "review_batch_size": DEFAULT_REVIEW_BATCH_SIZE,
            "allowed_hosts": ["finance.eastmoney.com", "wap.eastmoney.com"],
            "link_contains": ["/a/"],
            "keywords": list(CHINESE_AI_NEWS_KEYWORDS),
        },
        trust_level=70,
        fetch_interval_minutes=120,
    ),
    DefaultFrontierSource(
        key="eastmoney_social_hot",
        name="东方财富 社会热点",
        kind="news_html_index",
        url="https://news.eastmoney.com/",
        config={
            "max_items": 10,
            "candidate_links": 36,
            "review_batch_size": DEFAULT_REVIEW_BATCH_SIZE,
            "allowed_hosts": ["news.eastmoney.com", "wap.eastmoney.com"],
            "link_contains": ["/a/"],
            "keywords": [],
        },
        trust_level=66,
        fetch_interval_minutes=120,
    ),
)


def _keywords(source: FrontierNewsSource) -> list[str]:
    """Read keyword filters from source config with robust type coercion."""

    values = source.config.get("keywords") if isinstance(source.config, dict) else None
    if values is None:
        return list(AI_KEYWORDS)
    if not isinstance(values, list):
        return []
    return [str(value) for value in values if str(value).strip()]


def _review_batch_size(source: FrontierNewsSource) -> int:
    """Read the per-source count of new reviewables to enqueue during one collect pass."""

    raw_value = (
        source.config.get("review_batch_size") if isinstance(source.config, dict) else None
    )
    try:
        value = int(raw_value or DEFAULT_REVIEW_BATCH_SIZE)
    except (TypeError, ValueError):
        value = DEFAULT_REVIEW_BATCH_SIZE
    return max(1, min(10, value))


class FrontierNewsSourceFetcher:
    """Read configured feeds via caller-provided, bounded transport functions."""

    def __init__(
        self,
        read_url: Callable[[str], Awaitable[str]],
        read_json: Callable[[str], Awaitable[Any]],
    ) -> None:
        self._read_url = read_url
        self._read_json = read_json

    async def fetch_rss_entries(self, source: FrontierNewsSource) -> list[FetchedNewsEntry]:
        """Fetch and normalize RSS or Atom feed entries."""

        root = ET.fromstring(await self._read_url(source.url))
        entries: list[FetchedNewsEntry] = []
        nodes = root.findall(".//item") or [
            node for node in root if _local_name(node.tag) == "entry"
        ]
        for node in nodes[: self._max_items(source)]:
            title = _clean_text(_child_text(node, "title"))
            link = _entry_link(node)
            if not title or not link:
                continue
            raw_summary = (
                _child_text(node, "description")
                or _child_text(node, "summary")
                or _child_text(node, "content")
            )
            summary = _clean_text(raw_summary)
            author_value = _child_text(node, "author") or _child_text(node, "creator")
            entries.append(
                FetchedNewsEntry(
                    external_id=_clean_text(_child_text(node, "guid")) or link,
                    title=title,
                    url=link,
                    summary=summary or None,
                    author_names=[_clean_text(author_value)] if author_value else [],
                    published_at=_parse_datetime(
                        _child_text(node, "published")
                        or _child_text(node, "updated")
                        or _child_text(node, "pubDate")
                    ),
                    raw_payload=_safe_payload(_element_to_dict(node)),
                    image_url=_entry_image_url(node) or _html_image_url(raw_summary),
                )
            )
        return self._filter_entries(source, entries)

    async def fetch_xai_news_entries(self, source: FrontierNewsSource) -> list[FetchedNewsEntry]:
        """Fetch xAI's HTML news index and normalize linked announcement pages."""

        index_html = await self._read_url(source.url)
        urls = _extract_xai_news_urls(index_html, source.url)
        entries: list[FetchedNewsEntry] = []
        for url in urls[: self._max_items(source)]:
            try:
                detail_html = await self._read_url(url)
            except (TimeoutError, OSError):
                continue
            title = _html_meta_content(
                detail_html,
                ("og:title", "twitter:title", "title"),
            ) or _html_heading(detail_html)
            title = re.sub(r"\s+\|\s*xAI\s*$", "", _clean_text(title), flags=re.IGNORECASE)
            summary = _html_meta_content(
                detail_html,
                ("og:description", "twitter:description", "description"),
            )
            if not title:
                continue
            entries.append(
                FetchedNewsEntry(
                    external_id=url,
                    title=title,
                    url=url,
                    summary=summary or None,
                    author_names=["xAI"],
                    published_at=_parse_datetime(
                        _html_meta_content(
                            detail_html,
                            (
                                "article:published_time",
                                "date",
                                "datePublished",
                                "publishdate",
                            ),
                        )
                        or _html_first_date(detail_html)
                    ),
                    raw_payload=_safe_payload(
                        {
                            "source_kind": "xai_news",
                            "source_index_url": source.url,
                            "title": title,
                            "summary": summary,
                        }
                    ),
                    image_url=_safe_image_url(
                        _html_meta_raw_content(
                            detail_html,
                            ("og:image", "twitter:image", "image"),
                        )
                    ),
                )
            )
        return self._filter_entries(source, entries)

    async def fetch_arena_leaderboard_entries(
        self, source: FrontierNewsSource
    ) -> list[FetchedNewsEntry]:
        """Fetch Arena.ai leaderboard rows as benchmark-oriented frontier news entries."""

        page_html = await self._read_url(source.url)
        rows = _extract_arena_leaderboard_rows(page_html, source.url, self._max_items(source))
        entries: list[FetchedNewsEntry] = []
        leaderboard_date = _html_first_date(page_html)
        for row in rows:
            title = row["title"]
            rank = row["rank"]
            score = row.get("score") or ""
            provider = row.get("provider") or "Arena.ai"
            score_text = f"，分数 {score}" if score else ""
            summary = (
                f"Arena.ai Image-to-Video 榜单第 {rank} 名{score_text}；"
                f"模型：{title}。"
            )
            entries.append(
                FetchedNewsEntry(
                    external_id=f"{source.key}:{title}",
                    title=title,
                    url=row.get("url") or source.url,
                    summary=summary,
                    author_names=["Arena.ai", provider] if provider != "Arena.ai" else ["Arena.ai"],
                    published_at=_parse_datetime(leaderboard_date),
                    raw_payload=_safe_payload(
                        {
                            "source_kind": "arena_leaderboard",
                            "leaderboard_url": source.url,
                            "rank": rank,
                            "score": score,
                            "provider": provider,
                        }
                    ),
                )
            )
        return self._filter_entries(source, entries)

    async def fetch_news_html_index_entries(
        self, source: FrontierNewsSource
    ) -> list[FetchedNewsEntry]:
        """Fetch a trusted news index and normalize article detail pages.

        This generic fetcher is for ordinary media sites that do not expose a
        clean RSS feed for selected hot-news sections. The source config must restrict
        candidate URLs with allowed hosts and path fragments so the collector
        does not crawl an entire news site blindly.
        """

        index_html = await self._read_url(source.url)
        urls = _extract_news_html_index_urls(
            index_html,
            source.url,
            limit=self._candidate_link_limit(source),
            allowed_hosts=self._config_string_list(source, "allowed_hosts"),
            link_contains=self._config_string_list(source, "link_contains"),
        )
        entries: list[FetchedNewsEntry] = []
        for url in urls:
            try:
                detail_html = await self._read_url(url)
            except (TimeoutError, OSError):
                continue
            title = _html_meta_content(
                detail_html,
                ("og:title", "twitter:title", "title"),
            ) or _html_heading(detail_html)
            title = _strip_news_site_suffix(title)
            summary = _html_meta_content(
                detail_html,
                ("og:description", "twitter:description", "description"),
            ) or _html_first_paragraph(detail_html)
            if not title:
                continue
            entries.append(
                FetchedNewsEntry(
                    external_id=url,
                    title=title,
                    url=url,
                    summary=summary or None,
                    author_names=[
                        value
                        for value in [
                            _html_meta_content(
                                detail_html,
                                ("author", "article:author"),
                            )
                        ]
                        if value
                    ],
                    published_at=_parse_datetime(
                        _html_meta_content(
                            detail_html,
                            (
                                "article:published_time",
                                "date",
                                "datePublished",
                                "publishdate",
                                "pubdate",
                            ),
                        )
                        or _html_first_date(detail_html)
                    ),
                    raw_payload=_safe_payload(
                        {
                            "source_kind": "news_html_index",
                            "source_index_url": source.url,
                            "title": title,
                            "summary": summary,
                        }
                    ),
                    image_url=_safe_image_url(
                        _html_meta_raw_content(
                            detail_html,
                            ("og:image", "twitter:image", "image"),
                        )
                    ),
                )
            )
        return self._filter_entries(source, entries)

    async def fetch_arxiv_entries(self, source: FrontierNewsSource) -> list[FetchedNewsEntry]:
        """Query arXiv Atom API for configured AI categories."""

        categories = [str(item) for item in source.config.get("categories", []) if str(item)]
        entries: list[FetchedNewsEntry] = []
        failed_queries: list[str] = []
        max_items = self._max_items(source)
        for category in categories or ["cs.AI"]:
            if len(entries) >= max_items:
                break
            params = urllib.parse.urlencode(
                {
                    "search_query": f"cat:{category}",
                    "sortBy": "submittedDate",
                    "sortOrder": "descending",
                    "max_results": str(self._arxiv_category_limit(source, len(categories) or 1)),
                }
            )
            try:
                root = ET.fromstring(await self._read_url(f"{source.url}?{params}"))
            except (TimeoutError, OSError, ET.ParseError) as exc:
                failed_queries.append(f"{category}: {exc}")
                continue
            for node in [child for child in root if _local_name(child.tag) == "entry"]:
                title = _clean_text(_child_text(node, "title"))
                link = _entry_link(node) or _clean_text(_child_text(node, "id"))
                if not title or not link:
                    continue
                authors = [
                    _clean_text(_child_text(author, "name"))
                    for author in node
                    if _local_name(author.tag) == "author"
                ]
                entries.append(
                    FetchedNewsEntry(
                        external_id=_clean_text(_child_text(node, "id")) or link,
                        title=title,
                        url=link,
                        summary=_clean_text(_child_text(node, "summary")) or None,
                        author_names=[author for author in authors if author],
                        published_at=_parse_datetime(
                            _child_text(node, "published") or _child_text(node, "updated")
                        ),
                        raw_payload=_safe_payload(_element_to_dict(node)),
                    ),
                )
                if len(entries) >= max_items:
                    break
        if not entries and failed_queries:
            raise OSError("; ".join(failed_queries)[:1000])
        return self._filter_entries(source, entries)

    async def fetch_hacker_news_entries(
        self, source: FrontierNewsSource
    ) -> list[FetchedNewsEntry]:
        """Fetch Hacker News top stories and keep AI-related discussions or links."""

        ids = await self._read_json(source.url)
        if not isinstance(ids, list):
            return []
        entries: list[FetchedNewsEntry] = []
        candidate_count = int(source.config.get("candidate_items") or 60)
        for item_id in ids[:candidate_count]:
            item = await self._read_json(
                f"https://hacker-news.firebaseio.com/v0/item/{urllib.parse.quote(str(item_id))}.json"
            )
            if not isinstance(item, dict) or item.get("type") != "story":
                continue
            title = _clean_text(str(item.get("title") or ""))
            link = str(item.get("url") or f"https://news.ycombinator.com/item?id={item_id}")
            if not title or not self._matches_keywords(source, f"{title} {link}"):
                continue
            entries.append(
                FetchedNewsEntry(
                    external_id=str(item.get("id") or item_id),
                    title=title,
                    url=link,
                    summary=(
                        f"HN {item.get('score') or 0} points / "
                        f"{item.get('descendants') or 0} comments"
                    ),
                    author_names=[str(item.get("by"))] if item.get("by") else [],
                    published_at=datetime.fromtimestamp(int(item["time"]), tz=utcnow().tzinfo)
                    if item.get("time")
                    else None,
                    raw_payload=_safe_payload(item),
                )
            )
            if len(entries) >= self._max_items(source):
                break
        return entries

    async def fetch_github_entries(self, source: FrontierNewsSource) -> list[FetchedNewsEntry]:
        """Fetch recently updated GitHub repositories matching the configured query."""

        query = str(source.config.get("query") or "topic:ai")
        params = urllib.parse.urlencode(
            {
                "q": query,
                "sort": str(source.config.get("sort") or "updated"),
                "order": str(source.config.get("order") or "desc"),
                "per_page": str(self._max_items(source)),
            }
        )
        payload = await self._read_json(f"{source.url}?{params}")
        items = payload.get("items", []) if isinstance(payload, dict) else []
        entries: list[FetchedNewsEntry] = []
        for item in items:
            if not isinstance(item, dict):
                continue
            title = _clean_text(str(item.get("full_name") or item.get("name") or ""))
            link = str(item.get("html_url") or "")
            if not title or not link:
                continue
            description = _clean_text(str(item.get("description") or ""))
            entries.append(
                FetchedNewsEntry(
                    external_id=str(item.get("node_id") or item.get("id") or link),
                    title=title,
                    url=link,
                    summary=(
                        f"{description}\nStars: {item.get('stargazers_count') or 0}; "
                        f"language: {item.get('language') or 'unknown'}"
                    ),
                    author_names=[str((item.get("owner") or {}).get("login"))]
                    if isinstance(item.get("owner"), dict)
                    else [],
                    published_at=_parse_datetime(
                        str(item.get("pushed_at") or item.get("updated_at") or "")
                    ),
                    raw_payload=_safe_payload(item),
                )
            )
        return self._filter_entries(source, entries)

    def _filter_entries(
        self,
        source: FrontierNewsSource,
        entries: list[FetchedNewsEntry],
    ) -> list[FetchedNewsEntry]:
        """Apply optional keyword filters configured per source."""

        keywords = _keywords(source)
        if not keywords:
            return entries[: self._max_items(source)]
        filtered = [
            entry
            for entry in entries
            if self._matches_keywords(source, f"{entry.title} {entry.summary or ''} {entry.url}")
        ]
        return filtered[: self._max_items(source)]

    def _matches_keywords(self, source: FrontierNewsSource, text: str) -> bool:
        """Return true when text contains any configured source keyword."""

        lowered = text.lower()
        return any(keyword.lower() in lowered for keyword in _keywords(source))

    def _config_string_list(self, source: FrontierNewsSource, key: str) -> list[str]:
        """Read a list-like source config value as trimmed strings for fetcher filters."""

        values = source.config.get(key) if isinstance(source.config, dict) else None
        if isinstance(values, str):
            return [values.strip()] if values.strip() else []
        if not isinstance(values, list):
            return []
        return [str(value).strip() for value in values if str(value).strip()]

    def _max_items(self, source: FrontierNewsSource) -> int:
        """Read and bound per-source max item count to keep one run predictable."""

        raw_value = source.config.get("max_items") if isinstance(source.config, dict) else None
        try:
            value = int(raw_value or 10)
        except (TypeError, ValueError):
            value = 10
        return max(1, min(25, value))

    def _candidate_link_limit(self, source: FrontierNewsSource) -> int:
        """Read and bound the number of index links inspected before keyword filtering."""

        raw_value = (
            source.config.get("candidate_links") if isinstance(source.config, dict) else None
        )
        try:
            value = int(raw_value or (self._max_items(source) * 3))
        except (TypeError, ValueError):
            value = self._max_items(source) * 3
        return max(1, min(80, value))

    def _arxiv_category_limit(self, source: FrontierNewsSource, category_count: int) -> int:
        """Return the bounded per-category arXiv request size used to avoid slow broad queries."""

        raw_value = (
            source.config.get("arxiv_category_items") if isinstance(source.config, dict) else None
        )
        try:
            configured = int(raw_value) if raw_value is not None else None
        except (TypeError, ValueError):
            configured = None
        if configured:
            return max(1, min(10, configured))
        safe_category_count = max(1, category_count)
        return max(
            2,
            min(6, (self._max_items(source) + safe_category_count - 1) // safe_category_count),
        )
