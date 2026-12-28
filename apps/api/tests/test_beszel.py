"""直接走 FastAPI 路由和离线 Hub 协议，禁止访问任何外部主机或业务数据库。"""

from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import FastAPI
from fastapi.responses import JSONResponse

from app.api.v1 import admin_performance
from app.api.v1.dependencies import get_current_user
from app.core.config import Settings, get_settings
from app.core.exceptions import AppError
from app.db.session import get_session
from app.services import beszel

SYSTEM = "a" * 15
NAMES = [
    "parallellines-worker-2",
    "parallellines-tools-static",
    "pl-official-candidate-20261030-openwebui-1",
    "pl-official-candidate-20261030-newapi-1",
    "parallellines-entertainment-synapse-1",
    "parallellines-nginx-1",
    "other-api",
]


@pytest.mark.asyncio
async def test_admin_report(monkeypatch):
    """只读请求不随容器数增加；不泄露系统标识，拒绝失效授权及残缺响应。"""
    app = FastAPI()
    app.include_router(admin_performance.router, prefix="/api/v1")
    settings = Settings(_env_file=None)
    session = AsyncMock()
    app.dependency_overrides[get_session] = lambda: session
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(role="admin")

    @app.exception_handler(AppError)
    async def typed_error(_, error):
        return JSONResponse({"code": error.code}, status_code=error.status_code)

    path = "/api/v1/admin/performance"
    calls = []
    mode = "ok"
    now = beszel.utcnow()
    created = now.isoformat().replace("T", " ").replace("+00:00", "Z")
    stats = {"cpu": 0, "mp": 40, "dp": 5, "b": [1000, 40]}
    live = [
        {
            "name": name,
            "status": "Up 2 days",
            "health": 2,
            "updated": int(now.timestamp() * 1000),
            "cpu": 1,
            "memory": 64,
        }
        for name in NAMES
    ]
    collections = {
        "systems": [{"status": "up"}],
        "system_stats": [{"created": created, "stats": stats}],
        "containers": live,
        "container_stats": [
            {"created": created, "stats": [{"n": name, "c": 1, "m": 64} for name in NAMES]}
        ],
        "alerts": [{"name": "CPU", "triggered": True, "value": 80, "min": 5}],
    }

    def hub(request):
        calls.append(request.url.path)
        assert session.close.await_count > 0
        assert request.url.host == "pingx-beszel"
        if request.url.path.endswith("/users/auth-with-password"):
            return httpx.Response(200, json={"token": "fixture", "record": {"role": "readonly"}})
        assert request.method == "GET" and request.headers["Authorization"] == "fixture"
        assert SYSTEM in request.url.params["filter"]
        if mode == "denied":
            return httpx.Response(403, text="private")
        if mode == "timeout":
            raise httpx.ReadTimeout("private")
        key = request.url.path.split("/")[-2]
        return httpx.Response(200, json={"items": collections[key]})

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as api:
        factory = httpx.AsyncClient
        monkeypatch.setattr(beszel, "_session", None)
        monkeypatch.setattr(
            httpx, "AsyncClient", lambda **kw: factory(**kw, transport=httpx.MockTransport(hub))
        )
        assert (await api.get(path)).status_code == 503
        assert (await api.get(path + "?period=invalid")).status_code == 422
        assert not calls
        settings = Settings(
            _env_file=None,
            beszel_reader="test@example.invalid",
            beszel_system_id=SYSTEM,
            beszel_password="offline",
        )
        response = await api.get(path)
        assert response.headers["Cache-Control"] == "private, no-store"
        assert len(calls) == 6 and not any(
            s in response.text for s in (SYSTEM, "fixture", "other-api")
        )
        data = response.json()["data"]
        assert {row["project"] for row in data["containers"]} == {
            "main",
            "tools",
            "chat",
            "newapi",
            "tavern",
            "shared",
        }
        assert data["latest"]["cpu"] == 0 and data["latest"]["read_bps"] is None
        assert data["latest"]["sent_bps"] == 1000 and data["unmapped"] == 1
        assert data["alerts"][0]["triggered"] and len(data["container_trend"][0]["containers"]) == 6
        assert not data["stale"] and data["containers"][0]["state"] == "healthy"
        for period, interval in [("6h", 10), ("24h", 20), ("7d", 120), ("30d", 480)]:
            calls.clear()
            data = (await api.get(path + "?period=" + period)).json()["data"]
            assert data["interval_minutes"] == interval and len(calls) == 6
        collections["system_stats"] = []
        data = (await api.get(path)).json()["data"]
        assert data["stale"] and data["latest"] is None
        assert all(row["state"] == "stale" for row in data["containers"])
        collections["system_stats"] = [{"stats": {}}]
        for mode in ("malformed", "timeout", "denied"):
            response = await api.get(path)
            assert response.status_code == 502 and "private" not in response.text, mode
            expected = "monitor_access_denied" if mode == "denied" else "monitor_unavailable"
            assert response.json()["code"] == expected
        assert beszel._session is None
