"""用既有内存会话运行主站转发和独立工作台，不加载真实连接、消息或队列。"""

from contextlib import asynccontextmanager
from types import SimpleNamespace

import httpx
from fastapi import FastAPI

from app.api.v1.dependencies import oauth2_scheme
from app.api.workspace_contract import SOCKET_PATH
from app.core.config import get_settings
from app.db.session import get_session
from app.services.unified_auth import resolve_main_bearer_session
from desk_api import bridge, runtime
from desk_api.research_endpoints import build_research_router
from desk_api.runtime_config import DeskRuntime
from desk_api.share_endpoints import build_share_router


def mount_desk(monkeypatch, db, settings):
    """给测试挂载真实双端路由，记录转发内容与锁顺序；不向 MySQL 执行过程。"""
    locks, calls = [], []
    execute = db.execute

    async def sql(statement, params=None):
        if params is not None:
            assert str(statement).startswith("CALL parallellines.pl_desk_lock(")
            locks.append(params)
            return None
        return await execute(statement)

    monkeypatch.setattr(db, "execute", sql)
    monkeypatch.setattr(db, "close", db.rollback, raising=False)

    @asynccontextmanager
    async def local():
        try:
            yield db
        finally:
            await db.rollback()

    private_settings = DeskRuntime(
        desk_api_revision="a" * 40, desk_database_url="mysql+asyncmy://pl_desk@db/parallellines",
        desk_redis_url="redis://redis/0", refresh_token_days=30,
        workspace_mini_share_enabled=settings.workspace_mini_share_enabled,
        workspace_research_enabled=settings.workspace_research_enabled,
        workspace_todo_cloud_enabled=settings.workspace_todo_cloud_enabled,
    )
    monkeypatch.setattr(runtime, "runtime_settings", lambda: private_settings)
    monkeypatch.setattr(runtime, "async_sessionmaker", lambda *a, **kw: local)
    private = runtime.create_desk_app()

    async def uds(scope, receive, send):
        scope["client"] = None
        scope["server"] = (SOCKET_PATH, None)
        headers = dict(scope["headers"])
        calls.append((scope["method"], scope["path"], headers, scope["query_string"]))
        await private(scope, receive, send)

    monkeypatch.setattr(bridge, "handoff_active", lambda: True)
    monkeypatch.setattr(httpx, "AsyncHTTPTransport", lambda **kw: httpx.ASGITransport(app=uds))
    public = FastAPI()
    for build, route in (
        (build_share_router, bridge.WorkspaceBridgeRoute),
        (build_research_router, bridge.ResearchBridgeRoute),
    ):
        public.include_router(build(
            get_session, get_settings, oauth2_scheme, resolve_main_bearer_session,
            route_class=route,
        ), prefix="/api/v1")
    public.dependency_overrides[get_session] = lambda: db
    public.dependency_overrides[get_settings] = lambda: settings
    return SimpleNamespace(
        public=public, private=private, uds=uds, locks=locks, calls=calls,
        version=private_settings.desk_api_revision,
    )
