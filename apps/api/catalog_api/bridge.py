"""主站 15 个既有操作的传输适配器，保留 FastAPI 校验、账号依赖与原始 OpenAPI。"""

import asyncio
import inspect
import logging
import os
import re
import stat
from collections.abc import Callable
from functools import wraps
from pathlib import Path
from urllib.parse import quote

import httpx
from fastapi import Request, Response
from fastapi.routing import APIRoute

from catalog_api.dependencies import SOCKET_PATH
from catalog_api.visitor import rating_digest, submission_digest

LOG = logging.getLogger("catalog.bridge")
ACTIVE = Path(SOCKET_PATH).with_name("active")
FORWARD_HEADERS = ("content-type", "if-none-match")
RESPONSE_HEADERS = (
    "content-type", "cache-control", "etag", "x-parallellines-cache",
    "x-content-type-options", "x-catalog-revision",
)
# 内部服务最多接受到网关已放行的单次请求；不把上游故障转成嵌入式处理或写重试。
MAX_FORM_BYTES = 20 * 1024 * 1024


def route_class() -> type[APIRoute]:
    """原组合部署默认不接管；运维明确切换后，丢失挂载或连接失败必须停在目录边界。"""
    mode = os.environ.get("CATALOG_TRANSPORT", "embedded")
    if mode == "embedded":
        return APIRoute
    if mode != "socket":
        raise RuntimeError("invalid_catalog_transport")
    return CatalogBridgeRoute


def context_headers(name: str, request: Request, values: dict) -> dict[str, str]:
    """从主站已校验的参数生成最小上下文；不复制来路身份头、客户端凭据或原始 IP。"""
    headers = {key: request.headers[key] for key in FORWARD_HEADERS if key in request.headers}
    actor = values.get("current_user")
    if actor is not None:
        headers.update({
            "x-catalog-actor-id": str(actor.id),
            "x-catalog-actor-role": actor.role,
            "x-catalog-actor-status": actor.status,
        })
    if name in ("get_catalog", "rate_catalog_project"):
        digest = rating_digest(values["settings"], request)
        if digest is not None:
            headers["x-catalog-rating-digest"] = digest
    elif name == "submit_catalog_project":
        digest = submission_digest(values["settings"], request)
        if digest is not None:
            headers["x-catalog-submission-digest"] = digest
    return headers


def handoff_active() -> bool:
    """主站另行授权后才可启用，目录进程本身不能用同名普通文件伪造接管。"""
    fd = os.open(ACTIVE, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as marker:
        info = os.fstat(marker.fileno())
        return (
            stat.S_ISREG(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o077
            and info.st_nlink == 1 and marker.read(4) in (b"v1", b"v1\n")
        )


def unavailable() -> Response:
    """传输失败不返回内部地址或凭据，也不声称写入成功。"""
    return Response(status_code=503, headers={"Cache-Control": "private, no-store"})


async def forward(name: str, request: Request, values: dict) -> Response:
    """在平台完成权限与参数校验后转交一次；保留请求实体、重复查询键及 304 等原状态。"""
    headers = context_headers(name, request, values)
    if name == "get_catalog_submission_cover" and os.environ.get("CATALOG_R2_SCOPED") == "true":
        # 预览只对库中确认为旧 R2 的原图签发只读授权，本地投稿不依赖云端凭据。
        from catalog_api.r2_issuer import issue_headers

        headers.update(await issue_headers(name, values))
    # 身份已投影为普通字符串。发出内部请求前释放主站鉴权查询的只读连接。
    await values["session"].close()
    path = request.scope["path"]
    url = httpx.URL("http://catalog" + quote(path, safe="/"), query=request.scope["query_string"])
    if url.host != "catalog" or url.path != path:
        return Response(status_code=404)
    try:
        if not handoff_active():
            return unavailable()
        transport = httpx.AsyncHTTPTransport(uds=SOCKET_PATH, retries=0, trust_env=False)
        async with asyncio.timeout(29), httpx.AsyncClient(
            transport=transport, follow_redirects=False, trust_env=False,
            timeout=httpx.Timeout(connect=2, read=25, write=5, pool=2),
        ) as client:
            # HTTPX 默认请求头不参与用户身份，禁用压缩以便透传内容协商与 ETag。
            headers["accept-encoding"] = "identity"
            result = await client.request(
                request.method, url, content=await request.body(), headers=headers
            )
        if not re.fullmatch("[0-9a-f]{40}", result.headers.get("x-catalog-revision", "")):
            return unavailable()
        return Response(
            content=result.content, status_code=result.status_code,
            headers={k: result.headers[k] for k in RESPONSE_HEADERS if k in result.headers},
        )
    except (OSError, TimeoutError, httpx.HTTPError) as exc:
        LOG.warning("catalog_transport_failed operation=%s reason=%s", name, type(exc).__name__)
        return unavailable()


def _remote_endpoint(endpoint: Callable) -> Callable:
    """保留原函数签名，让 FastAPI 继续先作依赖解析、字段校验和授权。"""
    signature = inspect.signature(endpoint)
    params = list(signature.parameters.values())
    if "request" not in signature.parameters:
        params.append(
            inspect.Parameter("request", inspect.Parameter.KEYWORD_ONLY, annotation=Request)
        )

    @wraps(endpoint)
    async def dispatch(**values):
        return await forward(endpoint.__name__, values.pop("request"), values)

    dispatch.__signature__ = signature.replace(parameters=params)
    dispatch.catalog_bridge = True
    return dispatch


class CatalogBridgeRoute(APIRoute):
    """仅用于固定目录路由；重复 include_router 仍只包装一次。"""

    def __init__(self, path: str, endpoint: Callable, **kwargs):
        if not getattr(endpoint, "catalog_bridge", False):
            endpoint = _remote_endpoint(endpoint)
        super().__init__(path, endpoint, **kwargs)

    def get_route_handler(self):
        """表单解析会消耗原始流，先在请求大小限制内缓存一次，避免重编 multipart。"""
        original = super().get_route_handler()
        if self.endpoint.__name__ != "submit_catalog_project":
            return original

        async def handle(request: Request):
            raw = bytearray()
            async for part in request.stream():
                if len(raw) + len(part) > MAX_FORM_BYTES:
                    return Response(status_code=413)
                raw.extend(part)
            request._body = bytes(raw)
            return await original(request)

        return handle
