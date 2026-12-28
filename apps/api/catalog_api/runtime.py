"""目录独立进程入口。只在私有 Unix 套接字接收已分流的 HTTP 请求。"""

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from secrets import token_hex

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.core.exceptions import AppError
from app.db.capacity import create_role_engine, verify_role_engine
from app.schemas.common import ErrorPayload, ErrorResponse
from catalog_api.access import verify_access
from catalog_api.dependencies import is_trusted_socket, standalone_routers
from catalog_api.r2_access import request_access
from catalog_api.runtime_config import CatalogRuntime, runtime_settings
from catalog_api.uploads import require_catalog_storage

LOG = logging.getLogger("catalog.runtime")


def check_pool(engine: AsyncEngine) -> None:
    """核对正在使用的池本身，不把配置文件或容器数量当作配额证据。"""
    if verify_role_engine(engine, "catalog-api")["limit"] != 2:
        raise RuntimeError("catalog_pool_invalid")


def create_catalog_app() -> FastAPI:
    """Uvicorn 单进程工厂；不加载主站生命周期、迁移、定时任务或身份签发入口。"""
    settings = runtime_settings()
    require_catalog_storage(settings)
    engine = create_role_engine(settings.catalog_database_url.get_secret_value(), "catalog-api")
    check_pool(engine)
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        """只验目录账号本身，授权缺失及额外权限均不对外提供服务。"""
        try:
            try:
                async with asyncio.timeout(10), engine.connect() as conn:
                    await verify_access(conn)
            except Exception as exc:
                # 驱动的原始异常可能带数据库地址和账号，禁止写入日志。
                raise RuntimeError("catalog_access_check_failed:" + type(exc).__name__) from None
            yield
        finally:
            await engine.dispose()

    app = FastAPI(
        title="ParallelLines Catalog", docs_url=None, redoc_url=None,
        openapi_url=None, lifespan=lifespan,
    )

    async def catalog_session() -> AsyncIterator[AsyncSession]:
        """请求独占短会话，业务层仍决定原有的提交、回滚与封面补偿时机。"""
        async with sessions() as session:
            yield session

    def catalog_settings(request: Request) -> CatalogRuntime:
        """只把本次私有请求的临时能力交给服务，不改共享配置，也不向下一请求继承。"""
        if not settings.catalog_r2_scoped:
            return settings
        access = request_access(request)
        if access is None:
            return settings
        scoped = settings.model_copy()
        scoped._cover_access = access
        return scoped

    @app.middleware("http")
    async def internal_only(request: Request, call_next) -> Response:
        """连通性检查也不接受 TCP；禁止隐式信任客户端 IP、Cookie 或原始令牌。"""
        if not is_trusted_socket(request) or any(
            name in request.headers for name in ("authorization", "cookie", "x-real-ip")
        ):
            return Response(status_code=404)
        try:
            response = await call_next(request)
        except Exception as exc:
            # 私有端不可记录请求、表单、驱动堆栈或错误参数。
            LOG.error(
                "catalog_request_failed request=%s kind=%s", token_hex(12), type(exc).__name__
            )
            return Response(status_code=500, headers={"Cache-Control": "private, no-store"})
        response.headers["X-Catalog-Revision"] = settings.catalog_revision
        if request.url.path.startswith("/api/v1/admin/") or response.status_code >= 400:
            response.headers["Cache-Control"] = "private, no-store"
        return response

    @app.exception_handler(AppError)
    async def domain_error(_: Request, exc: AppError) -> JSONResponse:
        """沿用主站的业务错误结构。"""
        payload = ErrorResponse(
            error=ErrorPayload(code=exc.code, message=exc.message, details=exc.details)
        )
        return JSONResponse(status_code=exc.status_code, content=payload.model_dump())

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError) -> JSONResponse:
        """原始 API 的字段校验状态与错误层级保持一致。"""
        payload = ErrorResponse(error=ErrorPayload(
            code="validation_error", message="Request validation failed",
            details={"errors": exc.errors()},
        ))
        return JSONResponse(status_code=422, content=payload.model_dump())

    @app.get("/readyz", include_in_schema=False)
    async def ready() -> Response:
        """探针不创建第二个引擎、不读任何业务表。"""
        try:
            check_pool(engine)
            async with asyncio.timeout(3), engine.connect() as conn:
                if (await conn.exec_driver_sql("SELECT 1")).scalar_one() != 1:
                    raise ValueError
        except Exception:
            return Response(status_code=503)
        return JSONResponse({
            "status": "ready", "service": "parallellines-catalog-api",
            "revision": settings.catalog_revision,
        })

    for router in standalone_routers(catalog_session, catalog_settings):
        app.include_router(router, prefix="/api/v1")
    return app
