"""community 私有 API 路由。只装配本项目，原 URL 与权限依赖不变。"""

from fastapi import APIRouter

from app.api.v1 import (
    ai,
    boards,
    discussion,
    drafts,
    forum_answers,
    interactions,
    invites,
    localization,
    messages,
    moderation,
    notifications,
    posts,
    search,
    tags,
    topics,
)
from community_api.space import routes as space

router = APIRouter()
router.include_router(boards.router)
router.include_router(topics.router)
router.include_router(discussion.router)
router.include_router(posts.router)
router.include_router(interactions.router)
router.include_router(tags.router)
router.include_router(drafts.router)
router.include_router(moderation.router)
router.include_router(notifications.router)
router.include_router(localization.router)
router.include_router(search.router)
router.include_router(forum_answers.router)
router.include_router(invites.router)
router.include_router(ai.router)
router.include_router(messages.router)
router.include_router(space.router)
router.include_router(space.entry_router, prefix="/_entry", include_in_schema=False)


def invalidate_content() -> None:
    """只在圈子包内刷新跨项目变更涉及的内容缓存，不让其他应用引入话题路由。"""
    topics.invalidate_topic_write_response_caches(include_tags=True)
