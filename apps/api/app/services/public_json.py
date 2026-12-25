"""同一只读传输契约：按解压后实际字节数读取完整 JSON 对象。"""

import json
from typing import Any

import httpx


class PublicJsonTooLarge(ValueError):
    """完整响应超过调用方单次读取上限。"""


async def read_public_json(
    client: httpx.AsyncClient, url: str, *, max_bytes: int
) -> dict[str, Any]:
    """在既有客户端策略内读取一个对象；不重试、不保留截断内容。"""
    data = bytearray()
    async with client.stream("GET", url) as response:
        response.raise_for_status()
        async for chunk in response.aiter_bytes():
            if len(data) + len(chunk) > max_bytes:
                raise PublicJsonTooLarge("source_too_large")
            data.extend(chunk)
    value = json.loads(data)
    if not isinstance(value, dict):
        raise ValueError("invalid_document")
    return value
