"""仅处理单次目录请求授予的 R2 会话，不依赖主站密钥、代理或凭据链。"""

import asyncio
import hashlib
import hmac
import time
from datetime import UTC, datetime
from urllib.parse import urlsplit

import httpx

from app.core.exceptions import NotFoundError
from app.services.uploads import S3UploadStorage, storage_unavailable_error
from catalog_api.r2_access import BUCKET, ENDPOINT, Credential


class ScopedR2Storage(S3UploadStorage):
    """复用 S3 对象地址、密钥派生和读写接口，只在实际传输时使用当前会话。"""

    def __init__(self, credential: Credential) -> None:
        """凭据由内网请求解析并按操作选定；不接受自定义主机、路径或非 HTTPS 地址。"""
        if (
            not ENDPOINT.fullmatch(credential.endpoint_url)
            or not BUCKET.fullmatch(credential.bucket)
            or not 0 < credential.timeout <= 15
        ):
            raise storage_unavailable_error()
        self.endpoint = urlsplit(credential.endpoint_url)
        self.bucket = credential.bucket
        self.region = "auto"
        self.access_key = credential.access_key_id
        self.secret_key = credential.secret_access_key
        self.session_token = credential.session_token
        self.expires_at = credential.expires_at
        self.timeout = credential.timeout

    def _signed_headers(
        self, method: str, url: str, body: bytes, *, content_type: str | None,
    ) -> dict[str, str]:
        """R2 会话令牌必须纳入 SigV4 规范头和实际请求，不能追加到主站的长期签名。"""
        parsed = urlsplit(url)
        timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        day = timestamp[:8]
        payload_hash = hashlib.sha256(body).hexdigest()
        headers = {
            "host": parsed.netloc,
            "x-amz-content-sha256": payload_hash,
            "x-amz-date": timestamp,
            "x-amz-security-token": self.session_token,
        }
        if content_type:
            headers["content-type"] = content_type
        names = sorted(headers)
        signed = ";".join(names)
        canonical = "\n".join((
            method, parsed.path, parsed.query,
            "".join(f"{name}:{headers[name]}\n" for name in names), signed, payload_hash,
        ))
        scope = f"{day}/{self.region}/s3/aws4_request"
        message = "\n".join((
            "AWS4-HMAC-SHA256", timestamp, scope, hashlib.sha256(canonical.encode()).hexdigest(),
        ))
        signature = hmac.digest(self._signing_key(day), message.encode(), "sha256").hex()
        headers["authorization"] = (
            f"AWS4-HMAC-SHA256 Credential={self.access_key}/{scope}, "
            f"SignedHeaders={signed}, Signature={signature}"
        )
        return headers

    def _request(
        self, method: str, key: str, *, body: bytes = b"", content_type: str | None = None,
    ) -> bytes:
        """沿用 UploadService 在线程中的同步调用；不透出含令牌或对象路径的底层异常。"""
        try:
            return asyncio.run(self._send(method, self._object_url(key), body, content_type))
        except (OSError, httpx.HTTPError, ValueError):
            raise storage_unavailable_error() from None

    async def _send(
        self, method: str, url: str, body: bytes, content_type: str | None,
    ) -> bytes:
        """投递一次，禁止跳转或重试；从连接到收完响应都不能超出本次凭据有效期。"""
        budget = min(self.timeout, self.expires_at - time.time())
        if budget <= 0:
            raise storage_unavailable_error()
        headers = self._signed_headers(method, url, body, content_type=content_type)
        timeout = httpx.Timeout(budget, connect=min(3, budget))
        request = httpx.Request(
            method, url, headers=headers, content=body, extensions={"timeout": timeout.as_dict()},
        )
        # 直接调用传输层，不跟随 Location，也不落入客户端的 URL 访问日志。
        async with asyncio.timeout(budget), httpx.AsyncHTTPTransport(
            retries=0, trust_env=False,
        ) as transport:
            response = await transport.handle_async_request(request)
            try:
                if response.status_code == 404:
                    if method == "DELETE":
                        return b""
                    raise NotFoundError("upload_not_found", "Upload not found")
                if not response.is_success:
                    raise storage_unavailable_error({"status_code": response.status_code})
                if method != "GET":
                    return b""
                # 仅接收压缩后的 1200×800 封面，预留超过整张 RGBA 原始大小的空间。
                data = bytearray()
                async for chunk in response.aiter_raw():
                    if len(data) + len(chunk) > 4 * 1024 * 1024:
                        raise storage_unavailable_error()
                    data.extend(chunk)
                return bytes(data)
            finally:
                await response.aclose()
