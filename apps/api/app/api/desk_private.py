"""工作台敏感业务共用的私网传输。请求只来自通过主站授权的固定入口。"""

import asyncio
import json
import os
import re
from pathlib import Path

import httpx

from app.api.workspace_contract import SOCKET_PATH
from app.core.exceptions import AppError


def selected(marker: str, protocol: bytes) -> bool:
    """只按平台只读标记选取一次归属；读取错误和协议不符不能触发组合实现重试。"""
    if os.environ.get("PROJECT_ROUTES") != "v1" or os.environ.get("WORKSPACE_TRANSPORT") != "socket":
        return False
    from app.core.project_bridge import ROOT, private

    if private(ROOT / "enabled") != b"v1\n":
        raise ValueError("invalid_desk_routes")
    value = private(ROOT / marker, optional=True)
    if value is None:
        return False
    if value != protocol or private(Path(SOCKET_PATH).with_name("active")) not in (b"v1", b"v1\n"):
        raise ValueError("invalid_desk_registration")
    return True


async def post_json(
    path: str, payload: bytes, errors: dict[str, int], *, deadline: int, max_reply: int,
    params: dict[str, bool] | None = None,
) -> dict:
    """只通过本机套接字发送指定业务字段。按调用方的时间和响应上限整体接收，不转交身份或 Cookie。"""
    transport = httpx.AsyncHTTPTransport(uds=SOCKET_PATH, retries=0, trust_env=False)
    async with asyncio.timeout(deadline), httpx.AsyncClient(
        transport=transport, trust_env=False, follow_redirects=False,
        timeout=httpx.Timeout(connect=2, read=deadline - 2, write=5, pool=2),
    ) as client, client.stream(
        "POST", "http://desk-api/private/" + path,
        content=payload, params=params, headers={"content-type": "application/json", "accept-encoding": "identity"},
    ) as response:
        if (not re.fullmatch("[0-9a-f]{40}", response.headers.get("x-desk-api-revision", ""))
                or response.headers.get("content-type", "").split(";")[0] != "application/json"):
            raise ValueError("invalid_desk_response")
        raw = bytearray()
        async for chunk in response.aiter_bytes():
            if len(raw) + len(chunk) > max_reply:
                raise ValueError("oversized_desk_response")
            raw.extend(chunk)
        value = json.loads(raw)
        if not isinstance(value, dict):
            raise ValueError("invalid_desk_payload")
        if response.status_code == 200:
            return value
        # 不转交底层错误、字段回显或非当前业务的错误码。
        error = value["error"]
        code, message = error["code"], error["message"]
        if errors.get(code) != response.status_code or not isinstance(message, str):
            raise ValueError("invalid_desk_error")
        raise AppError(code, message, status_code=response.status_code)
