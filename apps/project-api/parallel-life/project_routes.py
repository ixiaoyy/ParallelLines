"""parallel-life 私有 API 路由。只装配本项目，原 URL 与权限依赖不变。"""

from fastapi import APIRouter

from app.api.v1 import (
    parallel_life,
)

router = APIRouter()
router.include_router(parallel_life.router)
