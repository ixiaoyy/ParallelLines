import base64
import json
import time
from datetime import UTC, datetime
from hashlib import sha256
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from PIL import Image
from pydantic import SecretStr

from app.api import ai_stream
from app.api.v1 import ai_exchange, resume_review, workspace_ai
from app.core.config import Settings, get_settings
from app.core.exceptions import AppError
from app.db.session import get_session
from app.services import ai_gateway
from app.services import workspace_ai as workspace_ai_service


@pytest.fixture
def isolated_ai(monkeypatch):
    """用真实路由和流式审核验证，模型网关、票据及登录均用隔离替身。"""
    application = FastAPI()
    application.include_router(workspace_ai.router)
    application.include_router(resume_review.router)
    observed = SimpleNamespace(
        wires=[], status=200, error_code=None, releases=0, vision=False,
        issued=0, todo=False, text="Here is a small example.", finish=None,
    )
    application.dependency_overrides[get_settings] = lambda: Settings(
        workspace_ai_vision_enabled=observed.vision,
        workspace_ai_todo_enabled=observed.todo,
    )
    application.dependency_overrides[get_session] = lambda: None

    @application.exception_handler(AppError)
    async def app_error(_request: Request, exc: AppError):
        return JSONResponse(status_code=exc.status_code, content={"error": {"code": exc.code}})

    login = SimpleNamespace(user=SimpleNamespace(id=7), session=SimpleNamespace(id="fixture"))
    resolve = AsyncMock(return_value=login)
    monkeypatch.setattr(workspace_ai, "resolve_main_bearer_session", resolve)
    monkeypatch.setattr(ai_gateway, "resolve_main_bearer_session", resolve)
    monkeypatch.setattr(
        ai_gateway, "decode_token",
        lambda *args, **kwargs: {"sid": "fixture", "exp": int(time.time()) + 60},
    )

    def gateway(request: httpx.Request):
        assert request.url.path == "/workspace-ai/internal/v1/chat/completions"
        assert request.content == observed.signed_body
        observed.wires.append(json.loads(request.content))
        if observed.status != 200:
            return httpx.Response(observed.status, json={"error": {"code": observed.error_code}})
        delta = {"choices": [{
            "index": 0, "delta": {"content": observed.text}, "finish_reason": observed.finish,
        }]}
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
            return {
                "models": ["fixture-model", "text-only"],
                "default_model": "text-only",
                "vision_models": ["fixture-model"],
            }

        async def acquire(self, _sub, _owner):
            pass

        async def issue(self, claims, wire):
            observed.signed_body, observed.claims = wire, claims
            observed.issued += 1
            return "fixture-ticket"

        async def release(self, _sub, _owner):
            observed.releases += 1

    monkeypatch.setattr(workspace_ai, "WorkspaceAi", Broker)
    monkeypatch.setattr(ai_stream, "WorkspaceAi", Broker)
    return application, observed


@pytest.mark.asyncio
async def test_todo_draft_requires_opt_in_and_one_reviewed_answer(isolated_ai):
    """复用真实 Agent 与解析链，网关只回模拟帧；异常和截断都不得重发。"""
    application, observed = isolated_ai
    application.dependency_overrides[get_session] = lambda: AsyncMock()
    body = {
        "text": "明天开会，后天交稿", "local_date": "2026-12-31",
        "selected_date": "2026-12-28", "timezone": "Asia/Shanghai",
    }
    path = "/workspace/ai/todo-draft"
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://isolated.invalid",
        headers={"Authorization": "Bearer fixture"},
    ) as client:
        assert (await client.post(path, json=body)).status_code == 503
        observed.todo = True
        assert (await client.post(path, json={**body, "previous": {}})).status_code == 422
        assert (await client.post(path, json={**body, "text": "字" * 2800})).status_code == 413
        assert not observed.wires
        expected = {"items": [
            {"date": "2027-01-01", "content": "开会"},
            {"date": "2027-01-02", "content": "交稿"},
        ]}
        observed.text = json.dumps(expected)
        observed.finish = "stop"
        response = await client.post(path, json=body)
        assert response.status_code == 200 and response.json() == expected
        assert response.headers["cache-control"] == "private, no-store"
        wire, = observed.wires
        message, = wire["messages"]
        assert message["role"] == "user" and body["local_date"] in message["content"]
        assert "tools" not in wire and "response_format" not in wire
        observed.finish = "length"
        assert (await client.post(path, json=body)).status_code == 502
        observed.finish = "stop"
        observed.text = '{"items":[{"date":"2027-02-29","content":"开会"}]}'
        assert (await client.post(path, json=body)).status_code == 502
        assert observed.issued == observed.releases == len(observed.wires) == 3


@pytest.mark.asyncio
async def test_todo_reminder_preview(isolated_ai):
    """时间草稿与旧版共享审核、计费；非法固定时间和无依据提醒均不可发布。"""
    application, observed = isolated_ai
    application.dependency_overrides[get_session] = lambda: AsyncMock()
    observed.todo = True
    observed.finish = "stop"
    body = {
        "text": "明早十点开会，提前15分钟提醒", "local_date": "2026-12-31",
        "selected_date": "2026-12-28", "local_time": "23:55", "timezone": "Asia/Shanghai",
    }
    path = "/workspace/ai/todo-draft"
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://isolated.invalid",
        headers={"Authorization": "Bearer fixture"},
    ) as client:
        assert (await client.post(path, json={**body, "local_time": "25:01"})).status_code == 422
        item = {
            "date": "2027-01-01", "time": "10:00", "repeat": "none",
            "content": "开会", "reminders": [15], "reminder_quote": "提前15分钟提醒",
        }
        observed.text = json.dumps({"items": [item]})
        response = await client.post(path, json=body)
        assert response.status_code == 200 and response.json() == {"items": [item]}
        assert "23:55" in observed.wires[0]["messages"][0]["content"]
        for change in [
            {"time": "24:01"}, {"reminders": ["2027-02-29T09:00"]},
            {"reminder_quote": "提前一小时"}, {"reminders": [-1]}, {"repeat": "hourly"},
        ]:
            observed.text = json.dumps({"items": [{**item, **change}]})
            assert (await client.post(path, json=body)).status_code == 502
        assert observed.issued == observed.releases == len(observed.wires) == 6


@pytest.mark.asyncio
async def test_reading_models_and_resume_cookie_remain_separate(isolated_ai, monkeypatch):
    """模型目录不计费；简历只使用通过来源与版本校验的中央会话，不接受工作台令牌替换。"""
    app, seen = isolated_ai
    epoch = "a" * 64
    login = SimpleNamespace(
        user=SimpleNamespace(id="9"), session=SimpleNamespace(id="15"),
        expires_at=datetime.fromtimestamp(int(time.time()) + 60, UTC),
    )
    service = Mock()
    service.cookie_login = AsyncMock(return_value=login)
    service.state_for.return_value.auth_epoch = epoch
    monkeypatch.setattr(resume_review, "UnifiedAuthService", lambda *_: service)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://isolated.invalid",
        headers={"Authorization": "Bearer fixture"},
    ) as client:
        assert (await client.get("/workspace/ai/models")).json()["default_model"] == "text-only"
        path = "/workspace/ai/resume-review"
        body = {"prompt": "Review", "auth_epoch": epoch}
        assert (await client.post(path, json=body)).status_code == 503
        app.dependency_overrides[get_settings] = lambda: Settings(
            workspace_resume_review_enabled=True
        )
        stale = await client.post(path, json={**body, "auth_epoch": "b" * 64})
        assert stale.status_code == 401 and seen.issued == 0
        assert "event: done" in (await client.post(path, json=body)).text
        assert seen.issued == seen.releases == 1 and service.require_main_write.call_count == 2
        assert seen.claims == {"sub": "9", "sid": "15", "exp": int(login.expires_at.timestamp())}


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
    application.include_router(ai_exchange.router, prefix="/api/v1")
    application.dependency_overrides[get_settings] = lambda: settings
    application.dependency_overrides[get_session] = lambda: None

    @application.exception_handler(AppError)
    async def app_error(_request: Request, exc: AppError):
        return JSONResponse(status_code=exc.status_code, content={"error": {"code": exc.code}})

    recheck = AsyncMock()
    monkeypatch.setattr(ai_exchange, "revalidate_main_session", recheck)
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


@pytest.mark.asyncio
async def test_workspace_image_is_opt_in_canonical_and_never_loads_remote_urls(
    isolated_ai, monkeypatch,
):
    application, observed = isolated_ai
    with BytesIO() as buf:
        Image.new("RGB", (40, 30), color="blue").save(
            buf, "JPEG", exif=b"Exif\x00\x00ignored-private-metadata"
        )
        image = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://isolated.invalid",
    ) as client:
        path = "/workspace/ai/stream"
        headers = {"Authorization": "Bearer fixture"}
        payload = {"prompt": "What color is the shape?", "image_data_url": image}
        assert (await client.post(path, json=payload, headers=headers)).status_code == 503
        assert observed.wires == []
        policy = await client.get("/workspace/ai/models", headers=headers)
        assert policy.json()["vision_models"] == []
        observed.vision = True
        policy = await client.get("/workspace/ai/models", headers=headers)
        assert policy.json()["vision_models"] == ["fixture-model"]
        disallowed = await client.post(
            path, json={**payload, "model": "text-only"}, headers=headers,
        )
        assert disallowed.status_code == 403
        for invalid in ("https://external.invalid/fetch.jpg", "data:image/jpeg;base64,invalid"):
            bad = await client.post(
                path, json={**payload, "image_data_url": invalid}, headers=headers,
            )
            assert bad.status_code == 422
        policy = type(ai_stream.ai_content_policy())(
            {"en": ["blocked-fixture"], "zh": ["测试策略词"]}, "fixture",
        )
        # Text review still runs before reviewing an accompanying JPEG.
        with monkeypatch.context() as patch:
            patch.setattr(ai_stream, "ai_content_policy", lambda: policy)
            blocked = await client.post(
                path, json={**payload, "prompt": "blocked-fixture"}, headers=headers,
            )
            assert blocked.json()["error"]["code"] == "ai_content_blocked"
        assert observed.wires == [] and observed.issued == 0
        result = await client.post(path, json=payload, headers=headers)
        assert result.status_code == 200 and "event: done" in result.text
    wire = observed.wires[0]
    assert wire["model"] == "fixture-model"
    assert wire["stream_options"] == {"include_usage": True}
    parts = wire["messages"][-1]["content"]
    assert [part["type"] for part in parts] == ["text", "image_url"]
    assert observed.issued == 1
    jpeg = base64.b64decode(parts[1]["image_url"]["url"].split(",", 1)[1])
    assert b"ignored-private-metadata" not in jpeg
    assert Image.open(BytesIO(jpeg)).size == (40, 30)


@pytest.mark.asyncio
async def test_workspace_ai_accepts_openai_native_stream_delta_fields():
    """真实 OpenAI 流式块携带 refusal:null、annotations:[] 等字段时应正常提取正文。"""
    first_delta = {
        "role": "assistant", "content": "", "refusal": None, "tool_calls": None,
    }
    usage_frame = {
        "id": "c1",
        "choices": None,
        "usage": {"prompt_tokens": 4, "completion_tokens": 8, "total_tokens": 12},
    }
    first_frame = json.dumps({"choices": [{"index": 0, "delta": first_delta}]})
    chunks = [
        f"event: message\ndata: {first_frame}\n\n",
        'data: {"choices":[{"index":0,"delta":{"reasoning":"internal"},"finish_reason":null}]}\n\n',
        'data: {"choices":[{"index":0,"delta":{"content":"你好，我是平行线 AI。"}}]}\n\n',
        'data: {"choices":[{"index":0,"delta":{"annotations":[]},"finish_reason":"stop"}]}\n\n',
        f"data: {json.dumps(usage_frame)}\n\n",
        "data: [DONE]\n\n",
    ]
    response = httpx.Response(
        200, headers={"Content-Type": "text/event-stream"}, content="".join(chunks),
    )
    output = "".join([part async for part in workspace_ai_service.reviewed_reply(response)])
    assert output == "你好，我是平行线 AI。"

    refusal_frame = {"choices": [{"index": 0, "delta": {"refusal": "Cannot assist"}}]}
    refusal_resp = httpx.Response(
        200,
        headers={"Content-Type": "text/event-stream"},
        content=f"data: {json.dumps(refusal_frame)}\n\ndata: [DONE]\n\n",
    )
    with pytest.raises(AppError) as refusal_err:
        _ = [part async for part in workspace_ai_service.reviewed_reply(refusal_resp)]
    assert refusal_err.value.code == "ai_content_blocked"

    tool_resp = httpx.Response(
        200,
        headers={"Content-Type": "text/event-stream"},
        content=(
            'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"id":"call_1"}]}}]}\n\n'
            "data: [DONE]\n\n"
        ),
    )
    with pytest.raises(AppError) as tool_err:
        _ = [part async for part in workspace_ai_service.reviewed_reply(tool_resp)]
    assert tool_err.value.code == "workspace_ai_invalid_reply"
