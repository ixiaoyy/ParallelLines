from fastapi import APIRouter

from app.api.seo import api_seo_router
from app.api.v1 import (
    admin,
    admin_analytics,
    admin_automation,
    admin_performance,
    afei,
    ai,
    ai_exchange,
    api_docs,
    auth,
    auth_chat_sso,
    auth_ext_translate,
    auth_unified,
    boards,
    cloud_translate,
    daily_reports,
    discussion,
    dongjing,
    drafts,
    email,
    events,
    feedback,
    forum_answers,
    health,
    integrations,
    interactions,
    invites,
    localization,
    migrations,
    moderation,
    notifications,
    parallel_life,
    posts,
    resume_review,
    search,
    site,
    tags,
    topics,
    uploads,
    users,
    wish_tree,
    workspace_ai,
    workspace_web,
)
from catalog_api import routes as catalog
from community_api.space import routes as space
from desk_api import routes as workspace

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(afei.router)
api_router.include_router(api_docs.router)
api_router.include_router(auth.router)
api_router.include_router(auth_chat_sso.router)
api_router.include_router(auth_ext_translate.router)
api_router.include_router(auth_unified.router)
api_router.include_router(email.router)
api_router.include_router(events.router)
api_router.include_router(boards.router)
api_router.include_router(catalog.router)
api_router.include_router(catalog.admin_router)
api_router.include_router(dongjing.router)
api_router.include_router(dongjing.admin_router)
api_router.include_router(feedback.router)
api_router.include_router(feedback.admin_router)
api_router.include_router(topics.router)
api_router.include_router(users.router)
api_router.include_router(posts.router)
api_router.include_router(interactions.router)
api_router.include_router(integrations.router)
api_router.include_router(localization.router)
api_router.include_router(invites.router)
api_router.include_router(notifications.router)
api_router.include_router(search.router)
api_router.include_router(tags.router)
api_router.include_router(moderation.router)
api_router.include_router(migrations.router)
api_router.include_router(uploads.router)
api_router.include_router(admin.router)
api_router.include_router(admin_analytics.router)
api_router.include_router(admin_automation.router)
api_router.include_router(admin_performance.router)
api_router.include_router(ai.router)
api_router.include_router(discussion.router)
api_router.include_router(forum_answers.router)
api_router.include_router(daily_reports.router)
api_router.include_router(site.router)
api_router.include_router(space.router)
api_router.include_router(wish_tree.router)
api_router.include_router(workspace.router)
api_router.include_router(workspace_ai.router)
api_router.include_router(cloud_translate.router)
api_router.include_router(workspace_web.router)
# 旧网址不变，简历和私网兑换各自挂载，工作台不再拥有它们的身份规则。
api_router.include_router(resume_review.router)
api_router.include_router(ai_exchange.router)
api_router.include_router(workspace.shares_router)
api_router.include_router(workspace.todos_router)
api_router.include_router(workspace.research_router)
api_router.include_router(parallel_life.router)
api_router.include_router(drafts.router)
api_router.include_router(api_seo_router)
