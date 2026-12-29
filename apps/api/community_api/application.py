"""圈子单进程私有 API 的生命周期、错误信封、连接上限与只读就绪检查。"""

import asyncio
import logging
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from secrets import token_hex

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import AsyncAdaptedQueuePool

from app.core.exceptions import AppError
from app.db.capacity import validate_budget
from app.schemas.common import ErrorPayload, ErrorResponse
from community_api import REVISION_HEADER
from community_api.access import verify_access

ROLE = "community-api"
POOL_TIMEOUT = 3


def create_private_api(
    db_url: str, revision: str, trusted: Callable[[Request], bool],
) -> tuple[FastAPI, Callable[[], AsyncIterator[AsyncSession]]]:
    """创建圈子唯一的私有应用和会话依赖；只接受校验后的专户配置及固定套接字检查。"""
    # 主站预算表外另有工作台两个、提醒一个，圈子合计一个，不按路由单独建池。
    validate_budget(30 - 2 - 1 - 1)
    engine = create_async_engine(
        db_url, pool_size=1, max_overflow=0, pool_pre_ping=True, pool_timeout=POOL_TIMEOUT,
        execution_options={"parallellines_db_role": ROLE},
    )
    log = logging.getLogger(ROLE + ".runtime")

    def check_pool() -> None:
        """核对实际池的连接上限和超时，不另建探测连接。"""
        pool = engine.pool
        if (
            engine.dialect.name != "mysql" or not isinstance(pool, AsyncAdaptedQueuePool)
            or engine.get_execution_options().get("parallellines_db_role") != ROLE
            or pool.size() != 1 or getattr(pool, "_max_overflow", None) != 0
            or pool.timeout() != POOL_TIMEOUT or getattr(pool, "_pre_ping", None) is not True
        ):
            raise RuntimeError("community_pool_invalid")

    check_pool()
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        """首个请求前核准专属账号；原始驱动异常可能带连接参数，不写入日志。"""
        try:
            try:
                async with asyncio.timeout(10):
                    async with engine.connect() as conn:
                        await verify_access(conn)
            except Exception as exc:
                raise RuntimeError(ROLE + "_access_check_failed:" + type(exc).__name__) from None
            yield
        finally:
            await engine.dispose()

    app = FastAPI(
        title=ROLE, docs_url=None, redoc_url=None,
        openapi_url=None, lifespan=lifespan, redirect_slashes=False,
    )

    async def private_session() -> AsyncIterator[AsyncSession]:
        """每次请求独占会话，沿用业务自身的加锁和提交时机。"""
        async with sessions() as session:
            yield session

    @app.middleware("http")
    async def internal_only(request: Request, call_next) -> Response:
        """错误仅记录关联标识与异常类型；圈子请求按访问者决定权限，不共享缓存。"""
        if not trusted(request):
            return Response(status_code=404, headers={"Cache-Control": "private, no-store"})
        try:
            response = await call_next(request)
        except Exception as exc:
            log.error(
                "private_request_failed request=%s kind=%s", token_hex(12), type(exc).__name__
            )
            response = Response(status_code=500)
        response.headers[REVISION_HEADER] = revision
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
        """沿用原字段校验响应；特定路由可在此之前处理私有字段错误。"""
        payload = ErrorResponse(error=ErrorPayload(
            code="validation_error", message="Request validation failed",
            details={"errors": exc.errors()},
        ))
        return JSONResponse(status_code=422, content=payload.model_dump())

    @app.get("/readyz", include_in_schema=False)
    async def ready() -> Response:
        """只用当前业务池验证连通性，不查询业务表。"""
        try:
            check_pool()
            async with asyncio.timeout(3), engine.connect() as conn:
                if (await conn.exec_driver_sql("SELECT 1")).scalar_one() != 1:
                    raise ValueError
        except Exception:
            return Response(status_code=503)
        return JSONResponse({
            "status": "ready", "service": "parallellines-" + ROLE,
            "revision": revision,
        })

    return app, private_session
