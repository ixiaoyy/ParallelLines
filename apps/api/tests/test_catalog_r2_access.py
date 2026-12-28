"""纯内存 R2 交接。只用合成账号，不向 Cloudflare 或实际数据库发请求。"""

import base64
import hashlib
from types import SimpleNamespace
from unittest.mock import patch

import jwt
import pytest
from fastapi import Request

from app.core.exceptions import AppError
from catalog_api.bridge import context_headers
from catalog_api.dependencies import SOCKET_PATH
from catalog_api.r2_access import HEADER, TTL_SECONDS, request_access
from catalog_api.r2_issuer import issue_headers
from catalog_api.uploads import _ScopedCovers


def request(path, method, headers):
    """只模拟已绑定的本机 UDS 请求，不建立连接。"""
    return Request({
        "type": "http", "method": method, "path": path, "client": None,
        "server": (SOCKET_PATH, None),
        "headers": [(k.encode(), v.encode()) for k, v in headers.items()],
    })


def test_r2_grants_are_request_scoped(monkeypatch):
    """签发与解析一起核对，临时声明不包含列桶、通用上传和主站签发权限。"""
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
    assert HEADER + "unknown" not in upload
    assert settings.upload_s3_secret_access_key not in str(upload)
    access = request_access(request(submit, "POST", upload))
    admin = context_headers(read, request(preview, "GET", forged), {
        "settings": settings, "current_user": actor,
    })
    view = request_access(request(preview, "GET", admin))
    assert view.cleanup is None
    for grant, actions, prefix in (
        (access.original, ["PutObject", "DeleteObject"], "catalog-submissions/"),
        (access.cleanup, ["DeleteObject"], "_thumbnails/catalog-submissions/"),
        (view.original, ["GetObject"], "catalog-submissions/"),
    ):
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
        assert "scope" not in claims and claims["actions"] == actions
        assert claims["paths"] == {"prefixPaths": [prefix], "objectPaths": []}

    key = "catalog-submissions/2026/12/" + "a" * 32 + ".webp"
    with patch("catalog_api.uploads.ScopedR2Storage") as storage:
        allowed = _ScopedCovers(access)
        allowed.write(key, b"upload", "image/webp")
        allowed.delete(key)
        allowed.delete("_thumbnails/" + key + ".webp")
        _ScopedCovers(view).read(key)
        assert [c.args[0] for c in storage.call_args_list] == [
            access.original, access.original, access.cleanup, view.original,
        ]
        with pytest.raises(AppError):
            allowed.read(key)
        with pytest.raises(AppError):
            _ScopedCovers(view).delete(key)
        with pytest.raises(AppError):
            allowed.write("uploads/other", b"bad", "image/webp")
        assert storage.call_count == 4

    assert not issue_headers(create, {"settings": settings, "cover": None})
    assert not issue_headers("review_catalog_submission", {"current_user": actor})
    actor.role = "moderator"
    assert not issue_headers(read, {"current_user": actor})
    assert not request_access(request(submit, "POST", {}))
    with pytest.raises(AppError):
        request_access(request(preview, "GET", upload))
    with pytest.raises(AppError):
        request_access(request(submit, "POST", {**upload, HEADER + "expires": "1000000000"}))
    with pytest.raises(AppError):
        request_access(request(submit, "POST", {**upload, HEADER + "endpoint": "https://invalid"}))
