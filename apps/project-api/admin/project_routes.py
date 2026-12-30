"""admin 私有 API 路由。只装配本项目，原 URL 与权限依赖不变。"""

from fastapi import APIRouter

from app.api.v1 import (
    admin,
    admin_analytics,
    admin_automation,
    admin_performance,
    feedback,
    game_candidates,
    integrations,
    migrations,
)

router = APIRouter()
router.include_router(admin.router)
router.include_router(admin_analytics.router)
router.include_router(admin_performance.router)
router.include_router(admin_automation.router)
router.include_router(migrations.router)
router.include_router(integrations.router)
router.include_router(feedback.admin_router)
router.include_router(game_candidates.router)
