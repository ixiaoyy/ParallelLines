"""只用合成凭据与内存传输验证签名和错误边界，不访问 R2 或数据库。"""

import asyncio
import time
from dataclasses import replace
from datetime import UTC, datetime
from unittest.mock import patch

import httpx
import pytest

from app.core.exceptions import AppError, NotFoundError
from catalog_api.r2_access import Credential
from catalog_api.r2_transport import ScopedR2Storage

KEY = "catalog-submissions/2026/01/" + "0" * 32 + ".webp"


@pytest.fixture
def credential():
    """返回仅供签名样本使用的虚构会话。"""
    return Credential(
        "https://" + "0" * 32 + ".r2.cloudflarestorage.com",
        "fixtures", "a" * 32, "b" * 64, "Zml4dHVyZQ==", int(time.time()) + 60, 8.0,
    )


def test_session_token_is_part_of_get_signature(credential):
    """固定签名样本同时约束区域、路径、临时令牌、正文及媒体类型。"""
    requests = []

    def send(request):
        requests.append(request)
        return httpx.Response(200, stream=httpx.ByteStream(b""))

    with patch("catalog_api.r2_transport.datetime") as clock, patch(
        "httpx.AsyncHTTPTransport", return_value=httpx.MockTransport(send)
    ) as transport:
        clock.now.return_value = datetime(2026, 1, 2, 3, 4, 5, tzinfo=UTC)
        ScopedR2Storage(credential).read(KEY)
    transport.assert_called_once_with(retries=0, trust_env=False)
    request, = requests
    assert request.headers["x-amz-security-token"] == credential.session_token
    assert request.headers["authorization"] == (
        f"AWS4-HMAC-SHA256 Credential={credential.access_key_id}/20260102/auto/s3/aws4_request, "
        "SignedHeaders=host;x-amz-content-sha256;x-amz-date;x-amz-security-token, "
        "Signature=830951a6703d6552f5e0afcae94beef46bdd7f40de47155cdec066fa5808d306"
    )
    assert request.extensions["timeout"]["connect"] == 3


def test_expiry_and_foreign_endpoint_prevent_sending(credential):
    """排队时过期或地址被改写时，不能创建网络传输。"""
    with patch("httpx.AsyncHTTPTransport") as transport:
        for invalid in (
            replace(credential, expires_at=0),
            replace(credential, endpoint_url=credential.endpoint_url + ".invalid"),
        ):
            with pytest.raises(AppError, match="temporarily unavailable"):
                ScopedR2Storage(invalid).read(KEY)
        transport.assert_not_called()


def test_reads_only_and_reject_redirects(credential):
    """历史原图只读，不允许写、删、越界或跟随重定向。"""
    statuses = iter([200, 404, 307])
    calls = []

    def send(request):
        calls.append(request.method)
        return httpx.Response(
            next(statuses), headers={"Location": "https://example.invalid/"},
            stream=httpx.ByteStream(b"stored"),
        )

    storage = ScopedR2Storage(credential)
    with patch("httpx.AsyncHTTPTransport", side_effect=lambda **_: httpx.MockTransport(send)):
        assert storage.read(KEY) == b"stored"
        with pytest.raises(NotFoundError):
            storage.read(KEY)
        with pytest.raises(AppError):
            storage.delete(KEY)
        with pytest.raises(AppError):
            storage.write(KEY, b"x", "image/webp")
        with pytest.raises(AppError):
            storage.read("avatars/other")
        with pytest.raises(AppError) as rejected:
            storage.read(KEY)
    assert rejected.value.details == {"status_code": 307}
    assert calls == ["GET", "GET", "GET"]


def test_total_timeout_is_bounded(credential):
    """整个请求超时保持既有存储错误，不重试。"""
    async def delayed(_):
        await asyncio.sleep(1)
        raise AssertionError("request did not time out")

    with patch("httpx.AsyncHTTPTransport", return_value=httpx.MockTransport(delayed)):
        with pytest.raises(AppError) as rejected:
            ScopedR2Storage(replace(credential, timeout=0.02)).read(KEY)
    assert rejected.value.code == "upload_storage_unavailable"
