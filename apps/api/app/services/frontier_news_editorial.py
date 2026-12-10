"""Frontier news editorial policy and reader-facing draft rendering."""

from __future__ import annotations

import re
from typing import Any

from app.db.base import as_shanghai_datetime
from app.models.news import FrontierNewsItem
from app.services.frontier_news_parsing import (
    _clean_text,
    _first_image_candidate,
)

HOT_NEWS_TAG = "热点资讯"
AI_TECH_TAG = "AI 科技"
SOCIAL_HOT_TAG = "社会热点"
AI_TECH_SOURCE_KINDS = frozenset(
    {"arxiv", "github_search", "hacker_news", "xai_news", "arena_leaderboard"}
)
AI_TECH_CATEGORY_KEYWORDS = (
    "artificial intelligence",
    "machine learning",
    "deep learning",
    "generative ai",
    "llm",
    "language model",
    "agent",
    "agentic",
    "multimodal",
    "openai",
    "anthropic",
    "claude",
    "gemini",
    "grok",
    "deepseek",
    "github",
    "repository",
    "arxiv",
    "大模型",
    "人工智能",
    "生成式",
    "AIGC",
    "智能体",
    "多模态",
    "机器人",
    "算法",
    "科技",
    "技术",
    "开源",
    "芯片",
    "半导体",
    "编程",
    "开发者",
    "论文",
)
INTERNAL_COPY_MARKERS = (
    "发布/出现了一条",
    "AI 前沿相关的信息",
    "审核",
    "送审",
    "人工核验",
    "人工事实判断",
    "资讯机器人发布",
    "小小资讯发布",
    "小小资讯整理",
    "发布到热点资讯",
    "进入人工审核流程",
    "原文可信度",
    "是否重复",
)


class FrontierNewsEditorial:
    """Classify source material and prepare public Chinese drafts without I/O."""

    def local_ai_prepare(self, item: FrontierNewsItem) -> dict[str, Any]:
        """Produce a deterministic Chinese draft replaceable by a real AI provider."""

        text = f"{item.title}\n{item.summary or ''}"
        item_type = self.classify_item(item, text)
        tags = self._suggest_tags(text, item_type)
        title = self._chinese_title(item.title, item_type)
        summary = self._chinese_summary(item)
        key_points = self._key_points(item)
        risk_flags = self._risk_flags(item)
        review_suggestion = "ready" if item.score >= 35 else "needs_edit"
        if item.score < 20:
            review_suggestion = "skip"
        return {
            "item_type": item_type,
            "tags": tags,
            "title": title,
            "summary": summary,
            "key_points": key_points,
            "why_it_matters": self._why_it_matters(item, item_type),
            "risk_flags": risk_flags,
            "review_suggestion": review_suggestion,
        }

    def build_topic_markdown(self, item: FrontierNewsItem, *, note: str | None = None) -> str:
        """Render a source-first news card without generic generated commentary."""

        del note
        lines = [
            ":::news-card",
            self._original_meta_line(item),
        ]
        image_url = self.image_url(item)
        if image_url:
            lines.append(f"![{_markdown_label(item.title)}]({image_url})")
        lines.extend(
            [
                f"[{_markdown_label(item.title)}]({item.canonical_url})",
                self._card_summary(item),
                ":::",
            ]
        )
        return "\n".join(line for line in lines if line).strip()

    def image_url(self, item: FrontierNewsItem) -> str:
        """Return a safe source-provided card image URL for the news card.

        Only explicit article/feed image fields are accepted. Avatars, generic
        URLs, and nested fallback links are intentionally ignored so text-only
        sources render left-aligned instead of showing misleading filler images.
        """

        payload = item.raw_payload if isinstance(item.raw_payload, dict) else {}
        return _first_image_candidate(
            payload,
            keys=("image_url", "image", "thumbnail", "thumbnail_url", "og_image"),
        )

    def _card_summary(self, item: FrontierNewsItem) -> str:
        """Return the concise summary shown inside the source card.

        The summary may come from AI整理 or upstream excerpt text. When both are
        missing, return an empty string so the card stays as title-only instead
        of inventing generic filler commentary.
        """

        summary = re.sub(r"^一句话[：:]\s*", "", _clean_text(item.ai_summary_zh)).strip()
        if (
            summary
            and not _contains_internal_copy(summary)
            and not _looks_like_low_value_summary(summary)
        ):
            return _truncate(summary, 420)
        original_excerpt = self._original_excerpt(item)
        if original_excerpt:
            return original_excerpt
        return ""

    def _original_meta_line(self, item: FrontierNewsItem) -> str:
        """Build the source/date/author metadata line shown directly under the original link."""

        parts = [f"来源：{item.source.name if item.source else '白名单来源'}"]
        if item.published_at or item.created_at:
            time_label = "原文时间" if item.published_at else "抓取时间"
            display_at = as_shanghai_datetime(item.published_at or item.created_at)
            parts.append(f"{time_label}：{display_at.date().isoformat()}")
        if item.author_names:
            parts.append(f"作者/来源账号：{', '.join(item.author_names[:6])}")
        return " · ".join(parts)

    def _original_excerpt(self, item: FrontierNewsItem) -> str:
        """Return a short upstream excerpt for the source-first repost block."""

        summary = _clean_text(item.summary)
        if summary and summary.lower() != _clean_text(item.title).lower():
            return _truncate(summary, 360)
        return ""

    def _public_key_points(self, item: FrontierNewsItem) -> list[str]:
        """Return public content points with any moderation/process bullets removed."""

        points = [
            _clean_text(point)
            for point in item.ai_key_points
            if _clean_text(point)
            and _clean_text(point).lower() != _clean_text(item.title).lower()
            and not _contains_internal_copy(_clean_text(point))
            and not _looks_like_low_value_point(_clean_text(point))
        ]
        if len(points) < 2:
            points = []
        for fallback in self._key_points(item):
            if len(points) >= 3:
                break
            if (
                fallback not in points
                and fallback.lower() != _clean_text(item.title).lower()
                and not _contains_internal_copy(fallback)
                and not _looks_like_low_value_point(fallback)
            ):
                points.append(fallback)
        return points[:3] or self._content_takeaways(item)[:3]

    def _public_interest(self, item: FrontierNewsItem) -> str:
        """Return public reader-interest copy, ignoring stored review guidance when present."""

        interest = _clean_text(item.ai_why_it_matters)
        if interest and not _contains_internal_copy(interest):
            return interest
        return self._why_it_matters(item, item.item_type)

    def topic_tags(self, item: FrontierNewsItem) -> list[str]:
        """Return normalized-looking tag labels while keeping within forum request limits."""

        tags = [HOT_NEWS_TAG, self._topic_category_tag(item), *item.suggested_tags]
        unique: list[str] = []
        for tag in tags:
            safe = str(tag).strip()[:48]
            if safe and safe not in unique:
                unique.append(safe)
        return unique[:8]

    def _topic_category_tag(self, item: FrontierNewsItem) -> str:
        """Choose the broad news category tag used for published hot-news topics.

        Key parameter: `item` is the collected material with source metadata.
        Return value: either `AI 科技` or `社会热点`. Side effect: none.
        """

        source = item.source
        if source and source.kind in AI_TECH_SOURCE_KINDS:
            return AI_TECH_TAG
        source_text = ""
        if source:
            source_text = f"{source.key} {source.name} {source.url}"
        item_text = f"{item.title} {item.summary or ''} {item.canonical_url}"
        if _contains_ai_tech_signal(source_text) or _contains_ai_tech_signal(item_text):
            return AI_TECH_TAG
        return SOCIAL_HOT_TAG

    def classify_item(self, item: FrontierNewsItem, text: str) -> str:
        """Classify material from source kind first, then text keywords for safe fallbacks."""

        source_kind = item.source.kind if item.source else None
        if source_kind == "arxiv":
            return "paper"
        if source_kind == "github_search":
            return "tool"
        if source_kind == "hacker_news":
            return "discussion"
        lowered = text.lower()
        if "arxiv" in lowered or "paper" in lowered or "论文" in lowered:
            return "paper"
        if "github" in lowered or "repository" in lowered or "repo" in lowered:
            return "tool"
        if "comments" in lowered or "hacker news" in lowered:
            return "discussion"
        return "news"

    def _suggest_tags(self, text: str, item_type: str) -> list[str]:
        """Suggest concise Chinese forum tags from keywords and item type."""

        lowered = text.lower()
        tags = ["论文" if item_type == "paper" else "工具" if item_type == "tool" else "动态"]
        keyword_tags = (
            ("llm", "大模型"),
            ("agent", "智能体"),
            ("multimodal", "多模态"),
            ("image-to-video", "视频生成"),
            ("text-to-video", "视频生成"),
            ("video generation", "视频生成"),
            ("grok imagine", "视频生成"),
            ("leaderboard", "评测"),
            ("arena", "评测"),
            ("benchmark", "评测"),
            ("rag", "RAG"),
            ("reasoning", "推理"),
            ("open source", "开源"),
            ("github", "开源"),
        )
        for keyword, tag in keyword_tags:
            if keyword in lowered and tag not in tags:
                tags.append(tag)
        return tags[:6]

    def _chinese_title(self, title: str, item_type: str) -> str:
        """Create a Chinese review title while preserving source nouns for fact safety."""

        prefix = {"paper": "论文", "tool": "开源", "discussion": "社区", "news": "动态"}.get(
            item_type,
            "动态",
        )
        cleaned = _clean_text(title).strip(" -—")
        if _contains_cjk(cleaned):
            return cleaned[:180]
        return f"【{prefix}】{cleaned}"[:180]

    def _chinese_summary(self, item: FrontierNewsItem) -> str:
        """Create a reader-facing Chinese summary from available title and source excerpt."""

        title = _clean_text(item.title)
        summary = _clean_text(item.summary)
        if summary and summary.lower() != title.lower():
            return _truncate(summary, 420)
        return self._focus_hint(item)

    def _key_points(self, item: FrontierNewsItem) -> list[str]:
        """Extract concise reader-facing takeaways from title and summary text."""

        sentences = _split_sentences(f"{item.title}. {item.summary or ''}")
        points = [_truncate(sentence, 140) for sentence in sentences if sentence][:2]
        for fallback in self._content_takeaways(item):
            if len(points) >= 3:
                break
            if fallback not in points:
                points.append(fallback)
        return points[:3]

    def _why_it_matters(self, item: FrontierNewsItem, item_type: str) -> str:
        """Explain practical reader interest without mentioning the moderation workflow."""

        type_label = {"paper": "研究方向", "tool": "开源工具", "discussion": "社区反馈"}.get(
            item_type,
            "行业动态",
        )
        title = item.title.lower()
        if "computer use" in title or "agent" in title:
            return (
                "如果你关注 AI 智能体，这类内容可以帮助判断模型从聊天走向实际操作电脑、"
                "调用工具和完成任务的进展。"
            )
        if item_type == "tool":
            return (
                "如果你在选型或跟踪开源生态，可以关注它解决的问题、集成成本、"
                "许可证和社区活跃度。"
            )
        if item_type == "paper":
            return (
                "如果你跟踪研究进展，可以关注它提出的问题、方法改动、实验结果，"
                "以及是否已经有可复现资源。"
            )
        if self._topic_category_tag(item) == SOCIAL_HOT_TAG:
            return f"这条{type_label}有助于快速了解社会热点、公共议题或正在发生的新变化。"
        return f"这条{type_label}有助于快速了解 AI 科技、产品或生态的最新变化。"

    def _focus_hint(self, item: FrontierNewsItem) -> str:
        """Infer one short reading guide from title keywords when no excerpt exists."""

        lowered = item.title.lower()
        hints: list[str] = []
        if "computer use" in lowered:
            hints.append("它关注能操作电脑界面或软件流程的 Computer Use Agents")
        if "agent" in lowered:
            hints.append("核心关键词是智能体/Agent")
        if "local" in lowered:
            hints.append("标题强调本地运行，可能涉及隐私、成本或部署门槛")
        if "fast" in lowered:
            hints.append("标题强调速度，可能与响应延迟或执行效率有关")
        if "image-to-video" in lowered or "video" in lowered:
            hints.append("它关注视频生成模型，适合留意画质、时长、音频和生成控制能力")
        if "leaderboard" in lowered or "arena" in lowered:
            hints.append("它来自模型榜单/竞技场，可作为能力对比线索，但仍需看评测口径")
        if not hints:
            return "原始来源没有提供更长摘要，可先根据标题和原文链接了解具体内容。"
        return "；".join(hints) + "。"

    def _content_takeaways(self, item: FrontierNewsItem) -> list[str]:
        """Build fallback public takeaways that describe the news content."""

        title = _clean_text(item.title)
        takeaways: list[str] = []
        lowered = title.lower()
        if "computer use" in lowered:
            takeaways.append(
                "内容方向：让 AI 智能体执行电脑操作任务，例如打开应用、点击界面或完成多步骤流程。"
            )
        if "local" in lowered:
            takeaways.append("看点之一：本地运行通常意味着更低延迟、隐私更可控，也可能降低云端调用依赖。")
        if "agent" in lowered:
            takeaways.append("看点之一：Agent 能力通常涉及任务规划、工具调用、环境观察和错误恢复。")
        if "image-to-video" in lowered or "text-to-video" in lowered or "video" in lowered:
            takeaways.append("内容方向：视频生成模型更新，重点通常包括分辨率、时长、运动一致性和音频控制。")
        if "leaderboard" in lowered or "arena" in lowered or "benchmark" in lowered:
            takeaways.append("看点之一：榜单/基准能提供横向比较，但要结合投票样本、误差和测试场景理解。")
        if item.summary:
            takeaways.append(f"摘要补充：{_truncate(_clean_text(item.summary), 140)}")
        else:
            takeaways.append("原文未提供长摘要，建议点开来源查看功能细节、演示和限制。")
        if not takeaways:
            takeaways.append(f"主题聚焦：{title}")
        return takeaways

    def _risk_flags(self, item: FrontierNewsItem) -> list[str]:
        """Generate human-review reminders rather than making factual claims."""

        flags = ["需人工核验原文"]
        if item.score < 35:
            flags.append("相关性分数偏低")
        if not item.summary:
            flags.append("来源摘要不足")
        if item.source and item.source.kind in {"hacker_news", "github_search"}:
            flags.append("社区/项目热度不等同于事实确认")
        return flags


def _contains_ai_tech_signal(text: str) -> bool:
    """Detect explicit AI or technology wording in source/title text.

    Key parameter: `text` is source metadata or article copy to classify.
    Return value: true when the text has an AI/technology signal. Side effect:
    none.
    """

    lowered = text.lower()
    if re.search(r"(?<![a-z0-9])ai(?![a-z0-9])", lowered):
        return True
    for keyword in AI_TECH_CATEGORY_KEYWORDS:
        needle = keyword.lower().strip()
        if needle and needle in lowered:
            return True
    return False


def _contains_cjk(value: str) -> bool:
    """Return true if text already contains Chinese/Japanese/Korean characters."""

    return bool(re.search(r"[\u3400-\u9fff]", value))


def _contains_internal_copy(value: str) -> bool:
    """Return true when generated copy leaks moderation/process wording unsuitable for readers."""

    return any(marker in value for marker in INTERNAL_COPY_MARKERS)


def _looks_like_low_value_point(value: str) -> bool:
    """Return true for fragments that are too short or look like broken title pieces."""

    cleaned = _clean_text(value)
    if len(cleaned) < 8:
        return True
    return bool(re.match(r"^\d+\s*[:：]", cleaned))


def _looks_like_low_value_summary(value: str) -> bool:
    """Return true when a summary only restates source/title metadata."""

    cleaned = _clean_text(value)
    return (
        cleaned.startswith("这条资讯来自")
        or "主题是「" in cleaned
        or _contains_internal_copy(cleaned)
    )


def _markdown_label(value: str, max_length: int = 150) -> str:
    """Return a safe, bounded label for the small Markdown link/image renderer."""

    label = re.sub(r"[\[\]\n\r]", " ", _clean_text(value))
    return _truncate(label, max_length) or "原文"


def _truncate(value: str, max_length: int) -> str:
    """Trim text to a maximum length without leaving extra whitespace."""

    cleaned = _clean_text(value)
    if len(cleaned) <= max_length:
        return cleaned
    return f"{cleaned[: max_length - 1].rstrip()}…"


def _split_sentences(value: str) -> list[str]:
    """Split source text into simple sentence-like chunks for key point extraction."""

    cleaned = _clean_text(value)
    return [
        part.strip(" .。;；")
        for part in re.split(r"[。!?！？;；]\s*|(?<!\d)\.(?!\d)\s*", cleaned)
        if part.strip()
    ]
