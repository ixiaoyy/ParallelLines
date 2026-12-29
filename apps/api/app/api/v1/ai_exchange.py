"""模型网关私网兑换入口。保留原路径、服务凭据和会话复核，不向公网开放。"""

import hmac
import json
import re
import time

from fastapi import APIRouter, Request, Response

from app.api.v1.dependencies import FunctionSessionDep, SettingsDep
from app.core.exceptions import AppError
from app.services import ai_gateway
from app.services.unified_auth import revalidate_main_session
from app.services.workspace_ai import PROOF, WorkspaceAi

router = APIRouter(prefix="/workspace/ai", tags=["workspace"])


@router.post("/redeem", include_in_schema=False)
async def redeem(
    request: Request, settings: SettingsDep, session: FunctionSessionDep, response: Response,
):
    """仅对有独立服务凭据的网关原子兑换；票据被消费后仍复核会话。"""
    broker = WorkspaceAi(settings)
    auths = request.headers.getlist("authorization")
    if len(auths) != 1 or not hmac.compare_digest(
        auths[0].encode(), ("Bearer " + broker.secret).encode()
    ):
        raise AppError("workspace_ai_service_denied", "服务授权无效。", status_code=401)
    body = await ai_gateway.read_json_body(request, 512)
    try:
        data = json.loads(body)
        ticket, digest = data["ticket"], data["digest"]
        if not PROOF.fullmatch(ticket) or not re.fullmatch(r"[a-f0-9]{64}", digest):
            raise ValueError
    except (ValueError, TypeError, KeyError):
        raise AppError("workspace_ai_ticket_invalid", "服务授权已失效。", status_code=401) from None
    claim = await broker.consume(ticket, digest)
    if claim["exp"] <= time.time():
        raise AppError("workspace_ai_session_invalid", "请重新登录主站。", status_code=401)
    await revalidate_main_session(session, settings, claim["sub"], claim["sid"])
    response.headers["Cache-Control"] = "private, no-store"
    return {"sub": claim["sub"]}
