"""主站私有 API 交接。已接管的项目经独占 socket 转发，不按健康状况改变写入归属。"""

import asyncio
import logging
import os
import re
import stat
from pathlib import Path
from secrets import token_hex
from urllib.parse import urlsplit

import httpx
import jwt
from fastapi import Request
from starlette.responses import Response, StreamingResponse

from app.core.config import Settings
from app.core.exceptions import AuthenticationError
from app.core.security import decode_token

ROOT = Path("/run/parallellines-projects")
OWNERS = {
    "afei": "afei",
    "wish-trees": "wish-star",
    "parallel-life": "parallel-life",
    "dongjing": "dongjing",
    "admin": "admin",
    **dict.fromkeys(
        (
            "boards",
            "topics",
            "posts",
            "tags",
            "space",
            "drafts",
            "notifications",
            "moderation",
            "search",
            "invites",
            "ai",
        ),
        "community",
    ),
}
REQUEST = {
    "accept",
    "accept-language",
    "content-type",
    "content-length",
    "if-match",
    "if-none-match",
    "if-modified-since",
    "if-range",
    "range",
    "origin",
    "referer",
    "user-agent",
    "x-request-id",
    "x-real-ip",
    "x-forwarded-for",
    "x-forwarded-proto",
    "x-dongjing-visitor",
    "x-wish-share",
    "x-wish-visitor",
    "x-parallellines-visitor",
    "last-event-id",
}
RESPONSE = {
    "cache-control",
    "content-disposition",
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "etag",
    "expires",
    "last-modified",
    "vary",
    "retry-after",
    "www-authenticate",
    "x-accel-buffering",
    "x-backup-sha256",
    "x-content-type-options",
    "content-security-policy",
}
_epoch = token_hex(16)
_entry_epoch: bytes | None = None


def owner(path: str, prefix: str) -> str | None:
    """按规范化的完整路径段划分业务；账户、目录审核、登录和私网兑换仍走平台。"""
    if not path.startswith(prefix + "/"):
        return None
    route = path[len(prefix) + 1 :].rstrip("/")
    if route == "users/messages":
        return "community"
    # 全站导出跨越所有业务表。只由原平台处理并执行原管理员校验，不能扩大后台专户读权。
    if route == "admin/exports/site":
        return None
    if route == "admin/catalog" or route.startswith("admin/catalog/"):
        return None
    if route == "admin/dongjing" or route.startswith("admin/dongjing/"):
        return "dongjing"
    return OWNERS.get(route.partition("/")[0])


def private(path: Path, *, optional: bool = False) -> bytes | None:
    """只信任平台只读挂载的 root 文件；异常路径不能当作未接管。"""
    try:
        fd = os.open(path, os.O_NOFOLLOW | os.O_RDONLY | os.O_NONBLOCK)
    except FileNotFoundError:
        if optional:
            return None
        raise
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(fd)
        if (
            not stat.S_ISREG(info.st_mode)
            or info.st_uid
            or info.st_nlink != 1
            or info.st_mode & 0o077
        ):
            raise ValueError("invalid_project_registration")
        return stream.read(129)


def forwarded_headers(request: Request, settings: Settings, name: str, key: str) -> dict[str, str]:
    """只传业务头。主站验证 access 后按项目重新封装同一身份和到期时间，不共享签名密钥。"""
    headers = {k: v for k, v in request.headers.items() if k in REQUEST}
    headers.update({"accept-encoding": "identity", "x-project-epoch": _epoch})
    if request.client:
        headers.setdefault("x-real-ip", request.client.host)
        headers.setdefault("x-forwarded-for", request.client.host)
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() == "bearer" and token:
        try:
            claims = decode_token(token, settings=settings)
            if not isinstance(claims.get("exp"), (int, float)):
                raise ValueError("missing_access_expiry")
            selected = {k: claims[k] for k in ("sub", "typ", "iat", "exp", "sid") if k in claims}
            headers["authorization"] = "Bearer " + jwt.encode(selected, key, algorithm="HS256")
        except AuthenticationError:
            # 不把无效令牌降级为匿名，也不把原文发往业务进程；保持原端点的可选认证行为。
            headers["authorization"] = "Bearer invalid"
    if name == "wish-star" and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        from app.services.wish_tree_limit import guest_source

        try:
            headers["x-wish-source"] = guest_source(settings, request)
        except ValueError:
            # 不可解析的地址交由原访客限频分支拒绝，不影响不使用地址的接口。
            headers["x-wish-source"] = "invalid"
    return headers


def invalidate() -> None:
    """跨进程写入后撤销平台本地缓存，圈子在下一次读之前根据新代次清空内容缓存。"""
    global _epoch
    from app.api.v1.site import (
        invalidate_public_site_extensions_cache,
        invalidate_public_site_settings_cache,
    )
    from app.api.v1.topics import invalidate_topic_write_response_caches

    _epoch = token_hex(16)
    invalidate_public_site_extensions_cache()
    invalidate_public_site_settings_cache()
    invalidate_topic_write_response_caches(include_tags=True)


def sync_entry_cache() -> None:
    """独立入口写入后使平台进程本地缓存失效。旧安装没有代次文件时仍按原流程处理。"""
    global _entry_epoch
    try:
        current = private(ROOT / "entry-cache/epoch", optional=True)
    except (OSError, ValueError):
        # 读不到代次时只禁用本地旧缓存，不能阻断账号、导出及其他公共接口。
        current = b"unavailable"
    if current is None and _entry_epoch is None:
        return
    if current != _entry_epoch or not re.fullmatch(rb"[a-f0-9]{32}", current or b""):
        invalidate()
        _entry_epoch = current


class PrivateResponse(StreamingResponse):
    """客户端断开、流超时或正常结束时都归还连接；收费请求和写入不重试。"""

    def __init__(self, result: httpx.Response, client: httpx.AsyncClient, headers: dict[str, str]):
        self.upstream = result
        self.client = client
        super().__init__(result.aiter_raw(), status_code=result.status_code, headers=headers)

    async def __call__(self, scope, receive, send):
        try:
            # 长通知流定期重连，单次读空闲超时由 HTTPX 另行限制。
            async with asyncio.timeout(3600):
                await super().__call__(scope, receive, send)
        finally:
            await self.upstream.aclose()
            await self.client.aclose()


async def project_response(request: Request, settings: Settings) -> Response | None:
    """仅显式接管后转发；没有登记时保持现有组合处理器，失败不能重复执行业务。"""
    sync_entry_cache()
    name = owner(request.scope["path"], settings.api_v1_prefix)
    if name is None or request.method == "OPTIONS":
        return None
    folder = ROOT / name
    client = None
    mark = None
    dirty = request.method not in {"GET", "HEAD"} and name in {"community", "admin"}
    try:
        if private(ROOT / "enabled") != b"v1\n":
            raise ValueError("missing_project_root")
        mark = private(ROOT / (name + ".active"), optional=True)
        if mark is None:
            return None
        if mark != b"v1\n":
            raise ValueError("unknown_protocol")
        # 空间沿用已有主站会话、评论风控和账号 ID 转交，绝不下发地址、令牌或客户端身份头。
        if name == "community" and request.url.path.startswith(settings.api_v1_prefix + "/space/"):
            request.state.private_space = True
            return None
        key = private(folder / "key")
        if (
            not key
            or not re.fullmatch(rb"[0-9a-f]{64}", key)
            or key.decode() == settings.jwt_secret_key
        ):
            raise ValueError("invalid_project_key")
        headers = forwarded_headers(request, settings, name, key.decode("ascii"))
        raw = request.scope["raw_path"]
        if request.scope["query_string"]:
            raw += b"?" + request.scope["query_string"]
        url = httpx.URL("http://localhost").copy_with(raw_path=raw)
        client = httpx.AsyncClient(
            transport=httpx.AsyncHTTPTransport(uds=str(folder / "run/api.sock"), retries=0),
            timeout=httpx.Timeout(90, connect=2, write=45, pool=2),
            trust_env=False,
        )
        body = request.stream() if request.method not in {"HEAD", "GET"} else None
        async with asyncio.timeout(120):
            result = await client.send(
                client.build_request(request.method, url, headers=headers, content=body),
                stream=True,
            )
        if not re.fullmatch("[a-f0-9]{40}", result.headers.get("x-project-revision", "")):
            raise ValueError("missing_project_revision")
        outbound = {k: v for k, v in result.headers.items() if k in RESPONSE}
        if result.status_code in {301, 302, 303, 307, 308}:
            location = urlsplit(result.headers["location"])
            if location.hostname != "localhost" or not location.path.startswith("/"):
                raise ValueError("unexpected_redirect")
            outbound["location"] = location.path + ("?" + location.query if location.query else "")
        outbound["x-project-revision"] = result.headers["x-project-revision"]
        response = PrivateResponse(result, client, outbound)
        client = None  # 流式响应负责持有和关闭客户端。
        return response
    except (OSError, ValueError, httpx.HTTPError, TimeoutError) as exc:
        # 不记录请求体、身份凭据、访客标识或上游异常原文。
        logging.getLogger(__name__).warning(
            "project_unavailable project=%s reason=%s", name, type(exc).__name__
        )
        return Response(status_code=503, headers={"Cache-Control": "private, no-store"})
    finally:
        if client is not None:
            await client.aclose()
        if dirty and mark is not None and not getattr(request.state, "private_space", False):
            invalidate()
