import json
import time
from hashlib import sha256
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import SecretStr

from app.api.v1 import workspace_ai
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.services import workspace_ai as workspace_ai_service


@pytest.fixture
def isolated_ai(monkeypatch):
    """用真实路由和流式审核验证，模型网关、票据及登录均用隔离替身。"""
    application = FastAPI()
    application.include_router(workspace_ai.router)
    application.dependency_overrides[get_settings] = lambda: None
    application.dependency_overrides[workspace_ai.get_session] = lambda: None

    @application.exception_handler(AppError)
    async def app_error(_request: Request, exc: AppError):
        return JSONResponse(status_code=exc.status_code, content={"error": {"code": exc.code}})

    observed = SimpleNamespace(wires=[], status=200, error_code=None, releases=0)
    login = SimpleNamespace(user=SimpleNamespace(id=7))
    monkeypatch.setattr(workspace_ai, "resolve_main_bearer_session", AsyncMock(return_value=login))
    monkeypatch.setattr(
        workspace_ai, "decode_token",
        lambda *args, **kwargs: {"sid": "fixture", "exp": int(time.time()) + 60},
    )

    def gateway(request: httpx.Request):
        assert request.url.path == "/workspace-ai/internal/v1/chat/completions"
        observed.wires.append(json.loads(request.content))
        if observed.status != 200:
            return httpx.Response(observed.status, json={"error": {"code": observed.error_code}})
        delta = {"choices": [{"index": 0, "delta": {"content": "Here is a small example."}}]}
        return httpx.Response(
            200, headers={"Content-Type": "text/event-stream"},
            content=f"data: {json.dumps(delta)}\n\ndata: [DONE]\n\n",
        )

    class Broker:
        url = "http://isolated.invalid"
        secret = "fixture"

        def __init__(self, _settings):
            pass

        def client(self):
            return httpx.AsyncClient(transport=httpx.MockTransport(gateway))

        async def models(self, _client):
            return {"models": ["fixture-model"], "default_model": "fixture-model"}

        async def acquire(self, _sub, _owner):
            pass

        async def issue(self, _claims, _wire):
            return "fixture-ticket"

        async def release(self, _sub, _owner):
            observed.releases += 1

    monkeypatch.setattr(workspace_ai, "WorkspaceAi", Broker)
    return application, observed


@pytest.mark.asyncio
async def test_workspace_ai_first_turn_followup_and_limits(isolated_ai):
    application, observed = isolated_ai
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://isolated.invalid",
    ) as client:
        path = "/workspace/ai/stream"
        headers = {"Authorization": "Bearer fixture"}
        assert (await client.post(path, json={"prompt": "Question"})).status_code == 401
        first = await client.post(path, json={"prompt": "Question"}, headers=headers)
        assert first.headers["Cache-Control"] == "private, no-store"
        assert "event: done" in first.text and "event: delta" in first.text
        followup = await client.post(path, json={
            "prompt": "Can you add a detail?",
            "previous": {"prompt": "Question", "answer": "Here is a small example."},
        }, headers=headers)
        assert "event: done" in followup.text
        bad = await client.post(path, json={
            "prompt": "Question",
            "previous": {"prompt": "Old", "answer": "a" * (workspace_ai.MAX_REPLY_BYTES + 1)},
        }, headers=headers)
        assert bad.status_code == 422
    assert [wire["messages"] for wire in observed.wires] == [
        [{"role": "user", "content": "Question"}],
        [
            {"role": "user", "content": "Question"},
            {"role": "assistant", "content": "Here is a small example."},
            {"role": "user", "content": "Can you add a detail?"},
        ],
    ]
    assert observed.releases == 2


@pytest.mark.asyncio
@pytest.mark.parametrize(("status", "code", "expected"), [
    (402, None, "workspace_ai_insufficient_quota"),
    (403, "insufficient_user_quota", "workspace_ai_insufficient_quota"),
    (403, "model_not_allowed", "workspace_ai_model_denied"),
    (403, "workspace_ai_account_unbound", "workspace_ai_account_unbound"),
    (403, "workspace_ai_account_denied", "workspace_ai_account_denied"),
    (401, "workspace_ai_session_invalid", "workspace_ai_session_invalid"),
    (401, "workspace_ai_ticket_invalid", "workspace_ai_interrupted"),
    (401, "invalid_service_credential", "workspace_ai_unavailable"),
])
async def test_workspace_ai_reports_actionable_errors(isolated_ai, status, code, expected):
    application, observed = isolated_ai
    observed.status, observed.error_code = status, code
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://isolated.invalid",
    ) as client:
        response = await client.post(
            "/workspace/ai/stream", json={"prompt": "Question"},
            headers={"Authorization": "Bearer fixture"},
        )
    assert "event: error" in response.text and expected in response.text
    assert "event: done" not in response.text
    assert observed.releases == 1


@pytest.mark.asyncio
async def test_workspace_ai_redeem_binds_digest_and_checks_current_session(monkeypatch):
    """跑真实签发与兑换入口；仅用内存替身代替 Redis 和主站数据库。"""
    rows = {}

    class TicketStore:
        async def set(self, key, value, *, nx, ex):
            assert nx and ex == 30
            if key in rows:
                return False
            rows[key] = value
            return True

        async def getdel(self, key):
            return rows.pop(key, None)

    monkeypatch.setattr(workspace_ai_service, "ai_redis", lambda _url: TicketStore())
    key = "S" * 43
    settings = SimpleNamespace(
        workspace_ai_gateway_url="https://isolated.invalid",
        workspace_ai_service_secret=SecretStr(key),
        redis_url="redis://unused",
    )
    application = FastAPI()
    application.include_router(workspace_ai.router, prefix="/api/v1")
    application.dependency_overrides[get_settings] = lambda: settings
    application.dependency_overrides[workspace_ai.get_session] = lambda: None

    @application.exception_handler(AppError)
    async def app_error(_request: Request, exc: AppError):
        return JSONResponse(status_code=exc.status_code, content={"error": {"code": exc.code}})

    recheck = AsyncMock()
    monkeypatch.setattr(workspace_ai, "revalidate_main_session", recheck)
    broker = workspace_ai_service.WorkspaceAi(settings)
    claims = {"sub": "200", "sid": "fixture-session", "exp": int(time.time()) + 60}
    digest = sha256(b"fixture-wire").hexdigest()
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://isolated.invalid",
    ) as client:
        path = "/api/v1/workspace/ai/redeem"
        headers = {"Authorization": "Bearer " + key}
        ticket = await broker.issue(claims, b"fixture-wire")
        proof = {"ticket": ticket, "digest": digest}
        assert (await client.post(path, json=proof)).status_code == 401
        assert not recheck.called
        success = await client.post(path, json=proof, headers=headers)
        assert success.json() == {"sub": "200"}
        assert success.headers["Cache-Control"] == "private, no-store"
        replay = await client.post(path, json=proof, headers=headers)
        assert replay.json()["error"]["code"] == "workspace_ai_ticket_invalid"
        recheck.assert_awaited_once_with(None, settings, "200", "fixture-session")
        another = await broker.issue(claims, b"fixture-wire")
        assert (await client.post(
            path, json={"ticket": another, "digest": "0" * 64}, headers=headers,
        )).status_code == 401
        assert (await client.post(
            path, json={"ticket": another, "digest": digest}, headers=headers,
        )).status_code == 401
        recheck.side_effect = AppError("unified_login_required", "请登录", status_code=401)
        revoked = await broker.issue(claims, b"fixture-wire")
        response = await client.post(
            path, json={"ticket": revoked, "digest": digest}, headers=headers,
        )
        assert response.json()["error"]["code"] == "unified_login_required"
