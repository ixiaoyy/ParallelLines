"""工作台独立服务工厂。只在私有 Unix 套接字接受主站转交的工作台操作。"""

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from secrets import token_hex

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import AsyncAdaptedQueuePool

from app.core.exceptions import AppError
from app.db.capacity import POOL_TIMEOUT, validate_budget
from app.schemas.common import ErrorPayload, ErrorResponse
from desk_api.access import verify_access, verify_cache
from desk_api.ai import router as ai_router
from desk_api.endpoints import build_routers
from desk_api.identity import (
    PRIVATE_OPERATIONS,
    get_context,
    is_trusted_socket,
    lock_share_author,
    resolve_session,
)
from desk_api.research_endpoints import build_research_router, research_action
from desk_api.runtime_config import DeskRuntime, runtime_settings
from desk_api.share_endpoints import build_share_router
from desk_api.web_material import router as reader_router

LOG = logging.getLogger("desk.runtime")
ROLE = "desk-api"
POOL_LIMIT = 2
WEATHER = "/api/v1/workspace/weather-city"
HOT_LISTS = "/api/v1/workspace/hot-lists"


def check_pool(engine: AsyncEngine) -> None:
    """检查实际进程持有的专用连接池，禁止借用主站额度。"""
    pool = engine.pool
    if (
        engine.dialect.name != "mysql"
        or engine.get_execution_options().get("parallellines_db_role") != ROLE
        or not isinstance(pool, AsyncAdaptedQueuePool)
        or pool.size() != POOL_LIMIT
        or getattr(pool, "_max_overflow", None) != 0
        or pool.timeout() != POOL_TIMEOUT
        or getattr(pool, "_pre_ping", None) is not True
    ):
        raise RuntimeError("desk_pool_invalid")


def _trusted(request: Request) -> bool:
    """天气仅接收单一来源；匿名入口不接受账号上下文，其他接口不接受原始凭据。"""
    if not is_trusted_socket(request):
        return False
    path = request.scope["path"]
    if any(name in request.headers for name in (
        "authorization", "proxy-authorization", "cookie", "forwarded", "x-forwarded-for",
    )):
        return False
    for name in ("x-real-ip", "cf-connecting-ip"):
        if len(request.headers.getlist(name)) > (1 if path == WEATHER else 0):
            return False
    # 私有操作由 get_context 继续检查身份和渠道头的个数及格式。
    if (request.method, path) in PRIVATE_OPERATIONS or research_action(request.method, path):
        return True
    return not any(name.startswith("x-workspace-") for name in request.headers)


def create_desk_app() -> FastAPI:
    """不运行主站生命周期、签发、迁移或提醒任务；仅注入经校验的服务配置。"""
    settings = runtime_settings()
    # 工作台两条连接已纳入全站预算，不在入口重复扣减。
    validate_budget(30)
    engine = create_async_engine(
        settings.desk_database_url.get_secret_value(),
        pool_size=POOL_LIMIT, max_overflow=0, pool_timeout=POOL_TIMEOUT, pool_pre_ping=True,
        execution_options={"parallellines_db_role": ROLE},
    )
    check_pool(engine)
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        """首个请求前确认两个专属账号；原始驱动异常可能带连接参数，不写入日志。"""
        try:
            try:
                async with asyncio.timeout(10):
                    async with engine.connect() as conn:
                        await verify_access(
                            conn, mini_share_enabled=settings.workspace_mini_share_enabled,
                            research_enabled=settings.workspace_research_enabled,
                        )
                    await verify_cache(settings.redis_url)
            except Exception as exc:
                raise RuntimeError("desk_access_check_failed:" + type(exc).__name__) from None
            yield
        finally:
            await engine.dispose()

    app = FastAPI(
        title="ParallelLines Desk", docs_url=None, redoc_url=None,
        openapi_url=None, lifespan=lifespan, redirect_slashes=False,
    )

    async def desk_session() -> AsyncIterator[AsyncSession]:
        """每次请求独占会话，写锁、计划和设备测试任务沿用原事务。"""
        async with sessions() as session:
            yield session

    def desk_settings() -> DeskRuntime:
        """只注入本进程启动时读取的只读配置。"""
        return settings

    @app.middleware("http")
    async def internal_only(request: Request, call_next) -> Response:
        """错误仅记录关联标识与异常类型；除成功热榜外禁止共享缓存。"""
        if not _trusted(request):
            return Response(status_code=404, headers={"Cache-Control": "private, no-store"})
        try:
            response = await call_next(request)
        except Exception as exc:
            LOG.error("desk_request_failed request=%s kind=%s", token_hex(12), type(exc).__name__)
            response = Response(status_code=500)
        response.headers["X-Desk-Api-Revision"] = settings.desk_api_revision
        if request.scope["path"] != HOT_LISTS or response.status_code != 200:
            response.headers["Cache-Control"] = "private, no-store"
        return response

    @app.exception_handler(AppError)
    async def domain_error(_: Request, exc: AppError) -> JSONResponse:
        """沿用主站业务错误结构。"""
        payload = ErrorResponse(
            error=ErrorPayload(code=exc.code, message=exc.message, details=exc.details)
        )
        return JSONResponse(status_code=exc.status_code, content=payload.model_dump())

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError) -> JSONResponse:
        """沿用原字段校验响应；清单与设备的敏感错误仍由待办路由先行处理。"""
        payload = ErrorResponse(error=ErrorPayload(
            code="validation_error", message="Request validation failed",
            details={"errors": exc.errors()},
        ))
        return JSONResponse(status_code=422, content=payload.model_dump())

    @app.get("/readyz", include_in_schema=False)
    async def ready() -> Response:
        """只用当前业务池验证连通性，不另建连接池或查询真实配置、清单和热榜。"""
        try:
            check_pool(engine)
            async with asyncio.timeout(3), engine.connect() as conn:
                if (await conn.exec_driver_sql("SELECT 1")).scalar_one() != 1:
                    raise ValueError
        except Exception:
            return Response(status_code=503)
        return JSONResponse({
            "status": "ready", "service": "parallellines-desk-api",
            "revision": settings.desk_api_revision,
        })

    app.include_router(ai_router)
    app.include_router(reader_router)
    for router in build_routers(desk_session, desk_settings, get_context, resolve_session):
        app.include_router(router, prefix="/api/v1")
    app.include_router(
        build_share_router(
            desk_session, desk_settings, get_context, resolve_session, lock_author=lock_share_author
        ),
        prefix="/api/v1",
    )
    app.include_router(
        build_research_router(desk_session, desk_settings, get_context, resolve_session),
        prefix="/api/v1",
    )
    return app
