"""Stable naming and ordering helpers for the forum."""

from __future__ import annotations

import json
import re
from hashlib import sha256

from sqlalchemy import case

from app.db.base import new_random_suffix
from app.models.forum import (
    Board,
    Tag,
)

SLUG_SEPARATOR_PATTERN = re.compile(r"[^a-z0-9]+")
TAG_SEPARATOR_PATTERN = re.compile(r"[^a-z0-9一-鿿_.-]+")
MENTION_PATTERN = re.compile(r"(?<![A-Za-z0-9_.-])@([A-Za-z0-9_.-]{3,32})")
LIKE_ESCAPE_PATTERN = re.compile(r"([%_\\])")
FEEDBACK_BOARD_SLUG = "feedback"

BOARD_DISPLAY_ORDER = (
    "announcements",
    "private-space",
    "resources",
    "benefits",
    "reading",
    "health",
    "news",
    "experience",
    "qna",
    "lounge",
)

ADMIN_ONLY_TOPIC_BOARD_SLUGS = frozenset({"announcements"})

TAG_DISPLAY_ORDER = (
    "公告",
    "集中帖",
    "精华神帖",
    "快问快答",
    "AI 科技",
    "社会热点",
    "原创",
    "资源分享",
    "福利羊毛",
    "教程",
    "作品集",
    "读书",
    "健康",
    "闲聊",
    "站务反馈",
    "活动",
    "发帖模板",
)


def slugify(value: str, *, fallback_prefix: str = "item") -> str:
    normalized = SLUG_SEPARATOR_PATTERN.sub("-", value.lower()).strip("-")
    return normalized or f"{fallback_prefix}-{new_random_suffix(4)}"


def normalize_tag_name(value: str) -> str:
    return TAG_SEPARATOR_PATTERN.sub("-", value.strip().lower()).strip("-#")


def board_display_order_expression():
    # Keep unlisted public boards before the feedback board so 社区反馈 remains the final board.
    return case(
        *((Board.slug == slug, index) for index, slug in enumerate(BOARD_DISPLAY_ORDER)),
        (Board.slug == FEEDBACK_BOARD_SLUG, len(BOARD_DISPLAY_ORDER) + 1),
        else_=len(BOARD_DISPLAY_ORDER),
    )


def tag_display_order_expression():
    return case(
        *((Tag.name == name, index) for index, name in enumerate(TAG_DISPLAY_ORDER)),
        else_=len(TAG_DISPLAY_ORDER),
    )


def notification_idempotency_key(
    *,
    kind: str,
    user_id: str,
    topic_id: str | None,
    post_id: str | None,
    actor_id: str | None,
    data: dict[str, object],
) -> str:
    payload = json.dumps(
        {
            "kind": kind,
            "user_id": user_id,
            "topic_id": topic_id,
            "post_id": post_id,
            "actor_id": actor_id,
            "data": data,
        },
        ensure_ascii=False,
        sort_keys=True,
        default=str,
    )
    return f"notification:{kind}:{user_id}:{sha256(payload.encode()).hexdigest()}"


def calculate_hot_score(*, reply_count: int, like_count: int, view_count: int) -> float:
    return round(reply_count * 2 + like_count + view_count / 100, 2)


def escape_like(value: str) -> str:
    return LIKE_ESCAPE_PATTERN.sub(r"\\\1", value)
