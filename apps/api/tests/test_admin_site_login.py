"""独立管理站：复用主站登录内存夹具，验证隔离、权限不提升和原站兼容。"""

from urllib.parse import parse_qs, urlsplit

import pytest

from app.api.v1 import admin, admin_analytics, admin_performance, dongjing, feedback
from app.models.user import User
from catalog_api.routes import admin_router as catalog_admin_router
from tests.test_unified_auth import (
    CALLBACK,
    CHALLENGE,
    CIRCLE,
    MAIN,
    PREFIX,
    VERIFIER,
    bearer,
    bootstrap,
)

pytest_plugins = ["tests.test_unified_auth"]

ADMIN = "https://admin.pingxingxian.space"
CLIENT = "parallellines-admin"
CALLBACK_ADMIN = ADMIN + "/auth/unified/callback"


@pytest.mark.asyncio
async def test_admin_callback_is_opt_in_and_does_not_promote_member(client, memory):
    """客户端登记不改变数据库角色；跨站兑换失败不影响正确回调。"""
    settings = memory[2]
    await bootstrap(client, settings)
    request = dict(
        client_id=CLIENT,
        redirect_uri=CALLBACK_ADMIN,
        state="admin-request",
        code_challenge=CHALLENGE,
        code_challenge_method="S256",
    )
    headers = {"Origin": MAIN}
    before = await client.post(PREFIX + "/authorize", json=request, headers=headers)
    assert before.status_code == 400
    settings.public_admin_url = ADMIN
    wrong = await client.post(
        PREFIX + "/authorize", json={**request, "redirect_uri": CALLBACK}, headers=headers
    )
    assert wrong.status_code == 400
    auth = await client.post(PREFIX + "/authorize", json=request, headers=headers)
    url = auth.json()["data"]["redirect_url"]
    assert url.startswith(CALLBACK_ADMIN + "?")
    code = parse_qs(urlsplit(url).query)["code"][0]
    payload = dict(client_id=CLIENT, redirect_uri=CALLBACK_ADMIN, code=code, code_verifier=VERIFIER)
    swap = await client.post(
        CIRCLE + PREFIX + "/exchange", json=payload, headers={"Origin": CIRCLE}
    )
    assert swap.status_code == 403
    exchange = await client.post(
        ADMIN + PREFIX + "/exchange", json=payload, headers={"Origin": ADMIN}
    )
    data = exchange.json()["data"]
    assert data["user"]["role"] == "user"
    assert "refresh_token" not in data
    assert data["expires_in"] <= 300
    replay = await client.post(
        ADMIN + PREFIX + "/exchange", json=payload, headers={"Origin": ADMIN}
    )
    assert replay.status_code == 400
    ticket = await client.post(
        ADMIN + PREFIX + "/logout-ticket",
        json={"return_uri": MAIN + "/"},
        headers={"Origin": ADMIN, "Authorization": "Bearer " + data["access_token"]},
    )
    assert ticket.status_code == 200
    assert ticket.json()["data"]["logout_url"].startswith(MAIN + "/auth/unified/logout?")


@pytest.mark.asyncio
@pytest.mark.parametrize("role", ["user", "moderator"])
async def test_non_admin_cannot_read_private_pages(app, client, memory, role):
    """直接读管理接口也走原服务权限；拒绝发生在访问业务表或外部统计之前。"""
    db, _, settings = memory
    db.get(User, "1").role = role
    db.commit()
    for router in (
        admin.router,
        admin_analytics.router,
        admin_performance.router,
        catalog_admin_router,
        dongjing.admin_router,
        feedback.admin_router,
    ):
        app.include_router(router, prefix="/api/v1")
    headers = {"Authorization": "Bearer " + bearer(settings)}
    for path in (
        "system",
        "users",
        "badges",
        "analytics/overview",
        "performance",
        "catalog",
        "catalog/submissions",
        "catalog/submissions/1/evidence",
        "catalog/submissions/1/cover",
        "feedback",
        "dongjing",
    ):
        response = await client.get(ADMIN + "/api/v1/admin/" + path, headers=headers)
        assert response.status_code == 403, (path, response.status_code)
