"""主站至私有 API 的单次转交，不透传来路凭据、不回退执行写请求。"""

import asyncio
import inspect
import logging
import os
import re
import stat
from collections.abc import Callable
from functools import wraps
from pathlib import Path

import httpx
from fastapi import Request, Response

from community_api import PROJECT_MODE, REVISION_HEADER, SOCKET_PATH

LOG = logging.getLogger(__name__)


def handoff_active(socket_path: str) -> bool:
    """验证主站受控的交接标记；不能由业务进程自行创建、替换成链接或放宽权限。"""
    if not hasattr(os, "O_NOFOLLOW"):
        return False
    marker = (Path("/run/parallellines-projects/community.active") if PROJECT_MODE
              else Path(socket_path).with_name("active"))
    fd = os.open(marker, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(stream.fileno())
        return (
            stat.S_ISREG(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o077
            and info.st_nlink == 1 and stream.read(4) in (b"v1", b"v1\n")
        )


def _unavailable() -> Response:
    """上游结果不明确时返回私有 503；绝不在组合入口重放本次写请求。"""
    return Response(status_code=503, headers={"Cache-Control": "private, no-store"})


def handoff_refusal(socket_path: str) -> Response | None:
    """接管未完成或标记不可读时先返回私有 503，不让调用端提前消耗写入额度。"""
    try:
        if handoff_active(socket_path):
            return None
    except OSError as exc:
        LOG.warning("private_handoff_unavailable reason=%s", type(exc).__name__)
    return _unavailable()


async def send_private(
    request: Request, *, path: str,
    headers: dict[str, str], body: bytes, params: dict,
) -> Response:
    """只向对应服务的受控套接字发送已校验的路径、查询和正文，限定总耗时和响应头。"""
    if body:
        headers["content-type"] = "application/json"
    headers["accept-encoding"] = "identity"
    # 主站风控可能等待数据库；实际交付前再次确认仍在接管状态。
    denied = handoff_refusal(SOCKET_PATH)
    if denied is not None:
        return denied
    try:
        transport = httpx.AsyncHTTPTransport(uds=SOCKET_PATH, retries=0, trust_env=False)
        async with asyncio.timeout(29), httpx.AsyncClient(
            transport=transport, follow_redirects=False, trust_env=False,
            timeout=httpx.Timeout(connect=2, read=25, write=5, pool=2),
        ) as client:
            result = await client.request(
                request.method, "http://community-api" + path,
                params=params, content=body, headers=headers,
            )
        if result.is_redirect or not re.fullmatch(
            r"[0-9a-f]{40}", result.headers.get(REVISION_HEADER, "")
        ):
            return _unavailable()
        return Response(
            content=result.content, status_code=result.status_code,
            headers={
                k: result.headers[k] for k in (
                    "content-type", "cache-control", "www-authenticate", REVISION_HEADER
                ) if k in result.headers
            },
        )
    except (OSError, TimeoutError, httpx.HTTPError) as exc:
        LOG.warning("private_transport_failed service=community-api reason=%s", type(exc).__name__)
        return _unavailable()


def _remote_endpoint(endpoint: Callable, forward: Callable) -> Callable:
    """仅替换已挂载处理器，保留 FastAPI 原签名、依赖解析及 OpenAPI。"""
    signature = inspect.signature(endpoint)
    params = list(signature.parameters.values())
    if "request" not in signature.parameters:
        params.append(
            inspect.Parameter("request", inspect.Parameter.KEYWORD_ONLY, annotation=Request)
        )

    @wraps(endpoint)
    async def dispatch(**values):
        # 只有尚未接管时才走原处理器；已交接请求失败绝不切回本地执行。
        if PROJECT_MODE and not getattr(values["request"].state, "private_space", False):
            if "request" not in signature.parameters:
                values.pop("request")
            return await endpoint(**values)
        return await forward(values.pop("request"), values)

    dispatch.__signature__ = signature.replace(parameters=params)
    dispatch.private_bridge = True
    return dispatch


class PrivateBridge:
    """重复 include_router 只包装一次；正文、错误和私有缓存仍由原路由类处理。"""

    forward: Callable

    def __init__(self, path: str, endpoint: Callable, **kwargs):
        """由具体路由绑定固定转交器，不能由客户端选择目的地。"""
        if not getattr(endpoint, "private_bridge", False):
            endpoint = _remote_endpoint(endpoint, self.forward)
        super().__init__(path, endpoint, **kwargs)
