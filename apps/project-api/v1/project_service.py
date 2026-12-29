"""单项目 FastAPI 入口，不装配主站路由、迁移、定时任务或其他业务进程。"""

import asyncio
import os
import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from sqlalchemy import text
from sqlalchemy.engine import make_url

from app.core.exceptions import AppError
from app.db.session import engine, settings
from app.schemas.common import ErrorPayload, ErrorResponse
import project_routes

NAME = os.environ["PROJECT_NAME"]
REVISION = os.environ["PROJECT_REVISION"]
USER = "pl_" + NAME.replace("-", "_")
_last_epoch = None


def verify_config() -> None:
    """镜像身份、独立账号、投影密钥和单连接限制不可被主站默认配置代替。"""
    url = make_url(settings.database_url)
    pool = engine.sync_engine.pool
    if (
        Path("/app/project-name").read_text("ascii").strip() != NAME
        or not re.fullmatch("[a-f0-9]{40}", REVISION)
        or url.drivername != "mysql+asyncmy"
        or url.username != USER
        or not url.password
        or url.host != "db"
        or url.database != "parallellines"
        or url.port not in (None, 3306)
        or settings.environment != "production"
        or settings.api_v1_prefix != "/api/v1"
        or settings.jwt_algorithm != "HS256"
        or not re.fullmatch("[0-9a-f]{64}", settings.jwt_secret_key)
        or pool.size() != 1
        or pool._max_overflow != 0
        or os.getenv("COMMUNITY_TRANSPORT", "embedded") != "embedded"
    ):
        raise RuntimeError("invalid_project_runtime")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """仅确认实际 MySQL 专户和连接，不造业务记录；退出时归还唯一连接。"""
    verify_config()
    try:
        async with asyncio.timeout(10), engine.connect() as conn:
            query = text("SELECT CURRENT_USER(), CURRENT_ROLE(), @@session.max_user_connections")
            account, role, limit = (await conn.execute(query)).one()
            if account.partition("@")[0] != USER or role != "NONE" or limit != 1:
                raise RuntimeError("unexpected_database_identity")
        yield
    finally:
        await engine.dispose()


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)


@app.middleware("http")
async def identify(request: Request, call_next):
    """标记真实镜像版本；新一代话题、审核或用户写入后不可返回旧的私有列表缓存。"""
    global _last_epoch
    # 实例仅监听本项目私有 socket；空间沿用原主站授权协议，其他接口使用独立会话投影。
    if request.scope.get("client") is not None or request.scope.get("server") != (
        "/run/project/api.sock",
        None,
    ):
        return Response(status_code=404)
    space = NAME == "community" and request.url.path.startswith("/api/v1/space/")
    if space:
        if any(
            k in request.headers
            for k in ("authorization", "cookie", "x-forwarded-for", "x-real-ip")
        ):
            return Response(status_code=404)
    elif request.url.path != "/readyz":
        epoch = request.headers.get("x-project-epoch", "")
        if not re.fullmatch("[a-f0-9]{32}", epoch):
            return Response(status_code=404)
        if NAME == "community" and _last_epoch != epoch:
            project_routes.invalidate_content()
            _last_epoch = epoch
    response = await call_next(request)
    response.headers["X-Project-Revision"] = REVISION
    if space:
        response.headers["X-Community-Revision"] = REVISION
        response.headers["Cache-Control"] = "private, no-store"
    return response


@app.exception_handler(AppError)
async def app_error(_request: Request, exc: AppError) -> JSONResponse:
    """沿用公开 API 的错误结构和状态码。"""
    payload = ErrorResponse(
        error=ErrorPayload(code=exc.code, message=exc.message, details=exc.details)
    )
    return JSONResponse(status_code=exc.status_code, content=payload.model_dump())


@app.exception_handler(RequestValidationError)
async def invalid(_request: Request, exc: RequestValidationError) -> JSONResponse:
    """保留原接口校验合同；敏感路径继续由各自路由类处理。"""
    payload = ErrorResponse(
        error=ErrorPayload(
            code="validation_error",
            message="Request validation failed",
            details={"errors": exc.errors()},
        )
    )
    return JSONResponse(status_code=422, content=payload.model_dump())


@app.get("/readyz")
async def ready() -> dict:
    """只验证本项目的在用池与版本，不向外部应用发起探测。"""
    async with asyncio.timeout(5), engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
    return {"name": NAME, "revision": REVISION, "limit": 1}


app.include_router(project_routes.router, prefix=settings.api_v1_prefix)
