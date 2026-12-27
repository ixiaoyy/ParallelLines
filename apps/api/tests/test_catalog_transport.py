"""只在 ASGI 内存传输中模拟主站与独立目录，不访问部署路径、网络或数据库。"""

import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi import FastAPI

from catalog_api import bridge
from catalog_api.access import EXPECTED, validate_privileges
from catalog_api.endpoints import build_routers


def grants():
    """按最小账号合同构造 MySQL 表级、列级混合授权，包含 sha256 等带数字列。"""
    for table in EXPECTED["SELECT"]:
        fields = []
        for verb, policies in EXPECTED.items():
            if table not in policies:
                continue
            columns = policies[table]
            suffix = "" if columns is None else " (" + ", ".join(sorted(columns)) + ")"
            fields.append(verb + suffix)
        yield f"GRANT {', '.join(fields)} ON `parallellines`.`{table}` TO `pl_catalog`@`%`"


def test_grants_are_exact_not_just_table_names():
    baseline = list(grants())
    validate_privileges(baseline)
    for drift in (
        baseline[:-1],
        baseline + ["GRANT SELECT ON `parallellines`.`users` TO `pl_catalog`@`%`"],
        baseline + ["GRANT ALL PRIVILEGES ON *.* TO `pl_catalog`@`%`"],
        [row.replace("sha256", "id") for row in baseline],
        [row.replace("pl_catalog", "appuser") for row in baseline],
        [row + " WITH GRANT OPTION" for row in baseline],
    ):
        with pytest.raises(ValueError):
            validate_privileges(drift)


@pytest.mark.asyncio
async def test_bridge_only_sends_verified_context_and_never_replays_a_write():
    session = SimpleNamespace(close=AsyncMock())
    actor = SimpleNamespace(id="71", status="active", role="moderator")
    settings = SimpleNamespace(catalog_rating_ip_secret="z" * 36, jwt_secret_key="x" * 38)
    app = FastAPI()
    for router in build_routers(
        lambda: session, lambda: settings, lambda: actor, route_class=bridge.CatalogBridgeRoute
    ):
        app.include_router(router, prefix="/api/v1")
    calls = []

    def reply(request):
        assert session.close.await_count == len(calls) + 1
        calls.append(request)
        forbidden = {"cookie", "authorization", "x-real-ip", "x-forwarded-for"}
        assert not forbidden & set(request.headers)
        if request.url.path.endswith("/views"):
            raise httpx.ReadTimeout("unknown outcome")
        headers = {
            "x-catalog-revision": "a" * 40, "set-cookie": "private", "etag": '"fixture"',
            "cache-control": "public, no-cache",
        }
        if request.url.path.endswith("/overview"):
            return httpx.Response(304, headers=headers)
        if "/admin/" in request.url.path:
            headers.update({"content-type": "image/webp", "cache-control": "private, no-store"})
            return httpx.Response(200, headers=headers, content=b"image")
        return httpx.Response(201, headers=headers, json={"accepted": True})

    forged = {
        "x-catalog-actor-role": "admin", "x-catalog-actor-id": "33",
        "x-catalog-rating-digest": "b" * 64, "x-catalog-submission-digest": "c" * 64,
        "authorization": "Bearer fixture", "cookie": "session=fixture",
        "x-real-ip": "192.0.2.11", "x-forwarded-for": "192.0.2.11",
    }
    client = httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://portal", headers=forged
    )
    async with client:
        with (
            patch.object(bridge, "handoff_active", return_value=True) as gate,
            patch.object(
                httpx, "AsyncHTTPTransport", side_effect=lambda **_: httpx.MockTransport(reply)
            ),
        ):
            public = await client.get(
                "/api/v1/catalog/overview?hero_slugs=&hero_slugs=a", headers={"if-none-match": "v"}
            )
            assert public.status_code == 304 and public.content == b""
            assert public.headers["etag"] == '"fixture"' and "set-cookie" not in public.headers
            assert calls[-1].headers["if-none-match"] == "v"
            assert calls[-1].url.query == b"hero_slugs=&hero_slugs=a"
            assert not any(k.startswith("x-catalog-") for k in calls[-1].headers)
            admin = await client.get("/api/v1/admin/catalog/submissions/12/cover")
            assert calls[-1].headers["x-catalog-actor-id"] == "71"
            assert calls[-1].headers["x-catalog-actor-role"] == "moderator"
            assert admin.content == b"image" and admin.headers["content-type"] == "image/webp"
            assert admin.headers["cache-control"] == "private, no-store"
            change = {"description": None, "sort_order": 0, "is_visible": False}
            await client.put("/api/v1/admin/catalog/projects/13", json=change)
            assert json.loads(calls[-1].content) == change
            form = client.build_request(
                "POST", "/api/v1/catalog/submissions",
                data={"category_name": "A", "project_name": "B", "url": "https://example.org"},
                files={"cover": ("a.png", b"image", "image/png")},
            )
            raw = await form.aread()
            response = await client.send(form)
            assert response.status_code == 201
            assert calls[-1].content == raw
            assert calls[-1].headers["content-type"] == form.headers["content-type"]
            assert calls[-1].headers["x-catalog-submission-digest"] != "c" * 64
            assert "x-catalog-actor-id" not in calls[-1].headers
            assert "x-catalog-rating-digest" not in calls[-1].headers
            rating = "/api/v1/catalog/projects/1/ratings"
            await client.post(rating, json={"score": 3})
            assert calls[-1].headers["x-catalog-rating-digest"] != "b" * 64
            count = len(calls)
            assert (await client.post(rating, json={"score": 9})).status_code == 422
            assert len(calls) == count
            views = "/api/v1/catalog/projects/1/views"
            assert (await client.post(views)).status_code == 503
            assert len(calls) == count + 1
            gate.return_value = False
            assert (await client.post(views)).status_code == 503
            assert len(calls) == count + 1


@pytest.mark.asyncio
async def test_runtime_is_uds_only_and_never_returns_platform_credentials():
    """在内存中观察真实 ASGI 中间件，禁止测试访问存储、数据库及套接字。"""
    from catalog_api import runtime
    from catalog_api.dependencies import SOCKET_PATH
    from catalog_api.runtime_config import CatalogRuntime

    settings = CatalogRuntime(
        catalog_revision="a" * 40,
        catalog_database_url="mysql+asyncmy://pl_catalog:fixture@db/parallellines",
        upload_storage_backend="local", upload_storage_path="/var/lib/parallellines/uploads",
    )
    with (
        patch.object(runtime, "runtime_settings", return_value=settings),
        patch.object(runtime, "require_catalog_storage"),
    ):
        app = runtime.create_catalog_app()

    async def private(scope, receive, send):
        scope["client"] = None
        scope["server"] = (SOCKET_PATH, None)
        await app(scope, receive, send)

    path = "/api/v1/admin/catalog"
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://catalog"
    ) as public:
        assert (await public.get(path)).status_code == 404
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=private), base_url="http://catalog"
    ) as client:
        assert (await client.get(path, headers={"authorization": "Bearer x"})).status_code == 404
        missing = await client.get(path)
        assert missing.status_code == 401
        assert missing.headers["x-catalog-revision"] == settings.catalog_revision
        denied = await client.get(path, headers={
            "x-catalog-actor-id": "1", "x-catalog-actor-status": "active",
            "x-catalog-actor-role": "user",
        })
        assert denied.status_code == 403
        assert denied.headers["cache-control"] == "private, no-store"
        assert (await client.get("/api/v1/auth/me")).status_code == 404
        assert (await client.get("/openapi.json")).status_code == 404
