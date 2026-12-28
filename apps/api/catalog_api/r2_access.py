"""R2 短期凭据的私有请求协议。只信任本机套接字，令牌最终由 R2 验签和授权。"""

import base64
import hashlib
import re
import time
from dataclasses import dataclass

from fastapi import Request

from app.services.uploads import storage_unavailable_error
from catalog_api.dependencies import is_trusted_socket

TTL_SECONDS = 120
ORIGINAL = "catalog-submissions/"
THUMBNAIL = "_thumbnails/catalog-submissions/"
HEADER = "x-catalog-r2-"
ENDPOINT = re.compile(r"https://([a-f0-9]{32})(?:[.](?:eu|us|fedramp))?[.]r2[.]cloudflarestorage[.]com")
BUCKET = re.compile(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]")
KEY_ID = re.compile(r"[A-Za-z0-9]{16,128}")
TOKEN = re.compile(r"[A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]{43}")


@dataclass(frozen=True, slots=True, repr=False)
class Credential:
    """只供当前请求选定动作使用；禁止写入配置、缓存、数据库或日志。"""

    endpoint_url: str
    bucket: str
    access_key_id: str
    secret_access_key: str
    session_token: str
    expires_at: int
    timeout: float


@dataclass(frozen=True, slots=True, repr=False)
class CoverAccess:
    """审核只读原图。投稿写原图，失败补偿删除原图和缩略图，分开授权。"""

    original: Credential
    cleanup: Credential | None


def request_access(request: Request) -> CoverAccess | None:
    """不解析或信任 JWT 中的身份，按主站固定头和当前路由派生 R2 会话，不复用其他请求。"""
    names = [name for name in request.headers if name.startswith(HEADER)]
    if not names:
        return None
    if not is_trusted_socket(request):
        raise storage_unavailable_error()
    path = request.scope["path"]
    submitting = request.method == "POST" and path == "/api/v1/catalog/submissions"
    reviewing = (
        request.method == "GET" and request.headers.getlist("x-catalog-actor-role") == ["admin"]
        and request.headers.getlist("x-catalog-actor-status") == ["active"]
        and re.fullmatch(r"/api/v1/admin/catalog/submissions/[0-9]{1,19}/cover", path)
    )
    fields = {"endpoint", "bucket", "key", "expires", "original"}
    if submitting:
        fields.add("cleanup")
    if not (submitting or reviewing) or {HEADER + field for field in fields} != set(names):
        raise storage_unavailable_error()
    if any(len(request.headers.getlist(name)) != 1 for name in names):
        raise storage_unavailable_error()
    data = {field: request.headers[HEADER + field] for field in fields}
    if (
        not ENDPOINT.fullmatch(data["endpoint"]) or not BUCKET.fullmatch(data["bucket"])
        or not KEY_ID.fullmatch(data["key"]) or not re.fullmatch("[0-9]{10}", data["expires"])
    ):
        raise storage_unavailable_error()
    expires = int(data["expires"])
    if not 0 < expires - int(time.time()) <= TTL_SECONDS:
        raise storage_unavailable_error()

    def credential(field: str) -> Credential:
        """由已签名的短期令牌派生会话密钥；不需要长期密钥，不传递明文临时密钥。"""
        token = data[field]
        if len(token) > 2048 or not TOKEN.fullmatch(token):
            raise storage_unavailable_error()
        raw = token.encode("ascii")
        return Credential(
            data["endpoint"], data["bucket"], data["key"], hashlib.sha256(raw).hexdigest(),
            base64.b64encode(b"jwt/" + raw).decode("ascii"), expires, 8.0,
        )

    return CoverAccess(credential("original"), credential("cleanup") if submitting else None)
