"""平台项目入口：只接收本机网关的请求，只对已明确交还的业务访问旧入口。"""

import asyncio
import logging
import os
from pathlib import Path
import re
from secrets import token_hex
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.project_bridge import (
    REQUEST, RESPONSE, ROOT, PrivateResponse, forwarded_headers, owner, private,
)

SOCKET = "/run/entry/api.sock"
REVISION = os.environ["ENTRY_REVISION"]
SETTINGS = get_settings()
EPOCH = Path("/run/entry-cache/epoch")
PREFIX = "/api/v1"
LOG = logging.getLogger("platform.entry")
app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)

if (not re.fullmatch("[0-9a-f]{40}", REVISION) or SETTINGS.environment != "production"
        or SETTINGS.api_v1_prefix != PREFIX or SETTINGS.jwt_algorithm != "HS256"
        or not os.environ.get("JWT_SECRET_KEY") or "CORS_ORIGINS" not in os.environ
        or any(k in os.environ for k in ("DATABASE_URL", "REDIS_URL", "WORKSPACE_AI_SERVICE_SECRET"))):
    raise RuntimeError("invalid_entry_identity")


def epoch() -> str:
    """从专用目录读取缓存代次；写入未结束时避免使用上一代列表。"""
    value = private(EPOCH, optional=True)
    if value is None or value == b"writing":
        return token_hex(16)
    if not re.fullmatch(rb"[0-9a-f]{32}", value):
        raise ValueError("invalid_entry_epoch")
    return value.decode("ascii")


def rotate(value: bytes) -> None:
    """只原子更新缓存代次，不写项目开关、密钥或套接字目录。"""
    temp = EPOCH.with_name("pending-" + token_hex(12))
    with os.fdopen(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600), "wb") as output:
        output.write(value)
    temp.replace(EPOCH)


def prepare(request: Request, name: str, connected: bool):
    """先确定本次唯一目标。原登录凭据仅在显式交还时给平台，绝不送给业务容器。"""
    raw = request.scope["raw_path"]
    if not raw.startswith(b"/api/v1/") or raw.startswith(b"//"):
        raise ValueError("invalid_api_path")
    if connected:
        folder = ROOT / name
        key = private(folder / "key")
        if not key or not re.fullmatch(rb"[0-9a-f]{64}", key) or key.decode() == SETTINGS.jwt_secret_key:
            raise ValueError("invalid_project_key")
        headers = forwarded_headers(request, SETTINGS, name, key.decode("ascii"))
        headers["x-project-epoch"] = epoch()
        # 新空间入口只接受本项目签发的身份，在圈子会话内复核权限与评论频率。
        if name == "community" and request.scope["path"].startswith(PREFIX + "/space/"):
            raw = b"/api/v1/_entry" + raw[len(b"/api/v1"):]
        url = httpx.URL("http://localhost")
        transport = httpx.AsyncHTTPTransport(uds=str(folder / "run/api.sock"), retries=0, trust_env=False)
    else:
        # 此分支只在该项目没有接管标记时进入。固定上游，不接受客户端指定的跳转地址。
        allowed = REQUEST | {"authorization", "cookie", "host"}
        headers = {k: v for k, v in request.headers.items() if k in allowed}
        headers["accept-encoding"] = "identity"
        url = httpx.URL("http://api:8000")
        transport = httpx.AsyncHTTPTransport(retries=0, trust_env=False)
    if request.scope["query_string"]:
        raw += b"?" + request.scope["query_string"]
    return url.copy_with(raw_path=raw), headers, transport


async def relay(request: Request, name: str) -> Response:
    """请求只投递一次。未知结果、协议错误、业务不可用都不会切到另一个进程重试。"""
    client = None
    dirty = False
    try:
        if private(ROOT / "enabled") != b"v1\n":
            raise ValueError("entry_not_registered")
        marker = private(ROOT / (name + ".active"), optional=True)
        if marker not in (None, b"v1\n"):
            raise ValueError("invalid_project_marker")
        connected = marker is not None
        url, headers, transport = prepare(request, name, connected)
        client = httpx.AsyncClient(transport=transport, follow_redirects=False, trust_env=False,
                                   timeout=httpx.Timeout(90, connect=2, write=45, pool=2))
        body = request.stream() if request.method not in {"HEAD", "GET", "OPTIONS"} else None
        if name in {"community", "admin"} and request.method not in {"HEAD", "GET", "OPTIONS"}:
            rotate(b"writing")
            dirty = True
        async with asyncio.timeout(120):
            result = await client.send(client.build_request(request.method, url, headers=headers, content=body),
                                       stream=True)
        outbound = {k: v for k, v in result.headers.items() if k in RESPONSE}
        if connected:
            revision = result.headers.get("x-project-revision", "")
            if not re.fullmatch("[a-f0-9]{40}", revision):
                raise ValueError("missing_project_revision")
            outbound["x-project-revision"] = revision
        if result.status_code in (301, 302, 303, 307, 308):
            location = urlsplit(result.headers.get("location", ""))
            if location.hostname not in {"localhost", request.url.hostname} or not location.path.startswith("/"):
                raise ValueError("unexpected_redirect")
            path = location.path.removeprefix(PREFIX + "/_entry")
            if path != location.path:
                path = PREFIX + path
            if owner(path, PREFIX) != name:
                raise ValueError("redirect_owner_changed")
            outbound["location"] = path + ("?" + location.query if location.query else "")
        response = PrivateResponse(result, client, outbound)
        client = None  # 流式响应持有连接直到结束或断开。
        return response
    except (OSError, ValueError, httpx.HTTPError, TimeoutError) as exc:
        LOG.warning("project_unavailable project=%s reason=%s", name, type(exc).__name__)
        return Response(status_code=503, headers={"Cache-Control": "private, no-store"})
    finally:
        if dirty:
            try:
                rotate(token_hex(16).encode())
            except OSError:
                LOG.error("entry_epoch_write_failed project=%s", name)
        if client is not None:
            await client.aclose()


@app.get("/readyz")
async def ready():
    """只确认入口自身和控制目录，其他项目停服不影响本入口发布。"""
    if private(ROOT / "enabled") != b"v1\n" or not os.access(EPOCH.parent, os.W_OK):
        return Response(status_code=503)
    return {"name": "entry", "revision": REVISION}


@app.api_route("/api/v1/{path:path}", methods=["GET", "HEAD", "PUT", "POST", "DELETE", "PATCH", "OPTIONS"])
async def dispatch(request: Request):
    """二次限定业务路径，平台导出、目录和私有兑换均不能借入口访问。"""
    name = owner(request.scope["path"], PREFIX)
    if name is None:
        return Response(status_code=404)
    return await relay(request, name)


app.add_middleware(CORSMiddleware, allow_origins=SETTINGS.cors_origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"],
                   expose_headers=["Content-Disposition", "X-PDF-Page-Count", "X-PDF-Translated-Segments"])


@app.middleware("http")
async def headers(request: Request, call_next):
    """只接收 Nginx 的 Unix 套接字；保持原关联 ID 和许愿星私有缓存政策。"""
    if request.scope.get("client") is not None or request.scope.get("server") != (SOCKET, None):
        return Response(status_code=404)
    response = await call_next(request)
    response.headers["x-request-id"] = request.headers.get("x-request-id", token_hex(16))
    response.headers["x-platform-entry"] = REVISION
    if owner(request.scope["path"], PREFIX) == "wish-star":
        response.headers["cache-control"] = "private, no-store"
    return response
