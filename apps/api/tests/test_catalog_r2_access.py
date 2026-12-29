"""纯内存 R2 交接。只用合成账号，不向 Cloudflare 或实际数据库发请求。"""

import base64
import hashlib
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import jwt
import pytest
from fastapi import Request

from app.core.exceptions import AppError
from catalog_api.bridge import context_headers
from catalog_api.dependencies import SOCKET_PATH
from catalog_api.r2_access import HEADER, TTL_SECONDS, request_access
from catalog_api.r2_issuer import issue_headers


def request(path, method, headers):
    """只模拟已绑定的本机 UDS 请求，不建立连接。"""
    return Request({
        "type": "http", "method": method, "path": path, "client": None,
        "server": (SOCKET_PATH, None),
        "headers": [(k.encode(), v.encode()) for k, v in headers.items()],
    })


@pytest.mark.asyncio
async def test_r2_grants_are_request_scoped(monkeypatch):
    """投稿不签发任何云权限；只给管理员的单个历史对象签发 GET。"""
    monkeypatch.setenv("CATALOG_R2_SCOPED", "true")
    account = "d" * 32
    host = account + ".r2.cloudflarestorage.com"
    settings = SimpleNamespace(
        upload_storage_backend="s3", upload_s3_endpoint_url="https://" + host,
        upload_s3_access_key_id="c" * 32, upload_s3_secret_access_key="x" * 64,
        upload_s3_bucket="test-only", catalog_rating_ip_secret="z" * 40,
    )
    actor = SimpleNamespace(id="43", role="admin", status="active")
    submit = "/api/v1/catalog/submissions"
    preview = "/api/v1/admin/catalog/submissions/8/cover"
    create = "submit_catalog_project"
    read = "get_catalog_submission_cover"
    forged = {HEADER + "original": "forged", HEADER + "unknown": "injected"}
    values = {"settings": settings, "cover": object()}
    with patch("catalog_api.bridge.submission_digest", return_value="d" * 64):
        upload = context_headers(create, request(submit, "POST", forged), values)
    assert not any(k.startswith(HEADER) for k in upload)
    assert await issue_headers(create, values) == {}
    assert request_access(request(submit, "POST", upload)) is None

    key = "catalog-submissions/2026/12/" + "a" * 32 + ".webp"
    values = {"settings": settings, "current_user": actor, "submission_id": "8",
              "session": AsyncMock()}
    with patch("catalog_api.r2_issuer.legacy_review_key", return_value=key) as legacy:
        assert not await issue_headers("review_catalog_submission", values)
        assert not await issue_headers(read, {**values, "submission_id": "invalid"})
        actor.role = "moderator"
        assert not await issue_headers(read, values)
        legacy.assert_not_called()
        actor.role = "admin"
        admin = context_headers(read, request(preview, "GET", forged), values)
        admin.update(await issue_headers(read, values))
        legacy.assert_awaited_once_with(values["session"], "8")
        legacy.return_value = None
        assert not await issue_headers(read, {**values, "settings": SimpleNamespace()})

    assert settings.upload_s3_secret_access_key not in str(admin)
    assert HEADER + "cleanup" not in admin and HEADER + "unknown" not in admin
    grant = request_access(request(preview, "GET", admin))
    raw = base64.b64decode(grant.session_token, validate=True)
    assert raw.startswith(b"jwt/")
    signed = raw[4:]
    assert hashlib.sha256(signed).hexdigest() == grant.secret_access_key
    claims = jwt.decode(
        signed, settings.upload_s3_secret_access_key, algorithms=["HS256"],
        audience=host, issuer=settings.upload_s3_access_key_id,
    )
    assert claims["sub"] == account and claims["bucket"] == "test-only"
    assert claims["exp"] == grant.expires_at == claims["iat"] + TTL_SECONDS
    assert "scope" not in claims and claims["actions"] == ["GetObject"]
    assert claims["paths"] == {"prefixPaths": [], "objectPaths": [key]}

    with pytest.raises(AppError):
        request_access(request(submit, "POST", admin))
    for override in ({"expires": "1000000000"}, {"endpoint": "https://invalid"},
                     {"cleanup": "obsolete"}):
        with pytest.raises(AppError):
            request_access(request(preview, "GET", {
                **admin, **{HEADER + k: v for k, v in override.items()},
            }))
