"""只用合成请求核对目录装配，不启动服务或打开数据库。"""

import hashlib
import hmac
from types import SimpleNamespace

import pytest
from starlette.requests import Request
from starlette.responses import Response

from app.core.exceptions import AppError, AuthenticationError
from app.schemas.catalog import CatalogRatingCreateRequest, CatalogResponse
from catalog_api.dependencies import SOCKET_PATH, current_actor, standalone_routers
from catalog_api.service import CatalogService
from catalog_api.submissions import CatalogSubmissionService
from catalog_api.visitor import rating_digest, submission_digest

RATING = (b"x-catalog-rating-digest", b"a" * 64)
SUBMISSION = (b"x-catalog-submission-digest", b"b" * 64)
ACTOR = (
    (b"x-catalog-actor-id", b"15"),
    (b"x-catalog-actor-role", b"admin"),
    (b"x-catalog-actor-status", b"active"),
)


def request(*headers, client=None, server=(SOCKET_PATH, None)):
    """构造本地套接字或不受信的普通 HTTP 请求，不经过网络。"""
    return Request({"type": "http", "headers": list(headers), "client": client, "server": server})


@pytest.fixture
def handlers():
    """直接使用独立包生成的路由处理函数，不给主站凭据或会话。"""
    routers = standalone_routers(lambda: None, lambda: object())
    return {route.name: route.endpoint for router in routers for route in router.routes}


def test_host_ignores_private_headers_and_preserves_distinct_digest_encodings():
    settings = SimpleNamespace(catalog_rating_ip_secret="", jwt_secret_key="s" * 40)
    incoming = request(
        RATING, SUBMISSION, (b"x-real-ip", b"::ffff:192.0.2.9"), client=("192.0.2.17", 80)
    )
    secret = settings.jwt_secret_key.encode()
    key = hmac.new(secret, b"catalog-submission-ip-key-v1", hashlib.sha256).digest()
    expected = hmac.new(key, b"192.0.2.9", hashlib.sha256).hexdigest()
    assert submission_digest(settings, incoming) == expected
    assert CatalogSubmissionService(None, settings)._ip_digest(incoming) == expected
    key = hmac.new(secret, b"catalog-rating-ip-key-v1", hashlib.sha256).hexdigest().encode()
    assert (
        rating_digest(settings, incoming) == hmac.new(key, b"192.0.2.9", hashlib.sha256).hexdigest()
    )


async def test_actor_uses_only_the_private_socket_and_requires_one_active_identity(handlers):
    actor = await current_actor(request(*ACTOR))
    assert (actor.id, actor.role, actor.status) == ("15", "admin", "active")
    for invalid in (
        request(*ACTOR, client=("127.0.0.1", 8000)),
        request(*ACTOR, server=("/wrong.sock", None)),
        request(*ACTOR, ACTOR[1]),
        request(*ACTOR[:2], (ACTOR[2][0], b"disabled")),
        request((ACTOR[0][0], b"0"), *ACTOR[1:]),
    ):
        with pytest.raises(AuthenticationError):
            await current_actor(invalid)

    member = await current_actor(request(ACTOR[0], (ACTOR[1][0], b"user"), ACTOR[2]))
    for method, code in (
        ("get_admin_catalog", "permission_denied"),
        ("get_pending_catalog_submissions", "catalog_submission_forbidden"),
    ):
        with pytest.raises(AppError) as error:
            await handlers[method](
                session=None, settings=object(), current_user=member, response=Response()
            )
        assert (error.value.status_code, error.value.code) == (403, code)


async def test_socket_keeps_optional_reads_and_fails_closed_on_identity_writes(
    handlers, monkeypatch
):
    async def read(service, req):
        observed.append(service._ip_digest(req, required=False))
        return CatalogResponse(categories=[])

    monkeypatch.setattr(CatalogService, "public_catalog", read)
    observed = []
    for bad in (
        request(),
        request(RATING, RATING, SUBMISSION, SUBMISSION),
        request((RATING[0], b"A" * 64), (SUBMISSION[0], b"abc")),
        request(RATING, SUBMISSION, client=("127.0.0.1", 8000)),
    ):
        args = dict(request=bad, response=Response(), session=None, settings=object())
        await handlers["get_catalog"](**args)
        assert observed[-1] is None
        with pytest.raises(AppError) as error:
            await handlers["rate_catalog_project"]("4", CatalogRatingCreateRequest(score=3), **args)
        assert (error.value.status_code, error.value.code) == (503, "catalog_rating_unavailable")
        with pytest.raises(AppError) as error:
            await handlers["submit_catalog_project"]("测试", "示例", "https://example.org/", **args)
        assert (error.value.status_code, error.value.code) == (
            503,
            "catalog_submission_unavailable",
        )

    async def submit(service, _payload, req, _cover):
        observed.append(service._ip_digest(req))
        return {"id": "3", "status": "pending"}

    monkeypatch.setattr(CatalogSubmissionService, "create_submission", submit)
    args = dict(
        request=request(RATING, SUBMISSION), response=Response(), session=None, settings=object()
    )
    await handlers["get_catalog"](**args)
    await handlers["submit_catalog_project"]("测试", "示例", "https://example.org/", **args)
    assert observed[-2:] == ["a" * 64, "b" * 64]
