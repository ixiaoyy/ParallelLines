"""主站与工作台的 AI 私网协议。业务输入和平台钱包凭据始终分离。"""

import json

import httpx

from app.api.desk_private import post_json, selected
from app.services.workspace_ai import unavailable

ERRORS = {
    "workspace_ai_request_too_large": 413, "workspace_ai_invalid_prompt": 422,
    "workspace_ai_vision_unavailable": 503, "workspace_ai_invalid_reply": 502,
    "workspace_ai_todo_unclear": 422,
}


def active() -> bool:
    """仅在平台已明确交接时使用工作台；交接后目录异常不得换回旧逻辑。"""
    try:
        return selected("desk-ai.active", b"plan-v1\n")
    except (OSError, ValueError):
        raise unavailable() from None


async def call(action: str, body: bytes | dict, *, vision: bool = False) -> dict:
    """仅转交工作台业务参数。无 Cookie、账号、授权头或模型凭据，不跟随重定向、不重试。"""
    if action not in {"models", "stream", "todo-plan", "todo-result"}:
        raise ValueError("unknown_desk_ai_action")
    params = {"vision": vision} if action == "stream" else {}
    payload = body if isinstance(body, bytes) else json.dumps(
        body, ensure_ascii=False, separators=(",", ":"),
    ).encode()
    try:
        return await post_json("ai/v1/" + action, payload, ERRORS, deadline=12, max_reply=512 * 1024, params=params)
    except (OSError, httpx.HTTPError, TimeoutError, ValueError, TypeError, KeyError):
        raise unavailable() from None
