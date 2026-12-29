"""工具箱简历润色。保留旧工作台前缀，不继承工作台 Bearer 入口。"""

import hmac
import re

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, ValidationError

from app.api.ai_stream import stream_reply
from app.api.v1.dependencies import FunctionSessionDep, SettingsDep
from app.core.exceptions import AppError
from app.services import ai_gateway
from app.services.unified_auth import UnifiedAuthService

router = APIRouter(prefix="/workspace/ai", tags=["workspace"])


class ResumePrompt(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str
    auth_epoch: str


@router.post("/resume-review", response_class=StreamingResponse)
async def resume_review(request: Request, settings: SettingsDep, session: FunctionSessionDep):
    """只用中央会话给简历润色扣当前账号钱包，不接受浏览器指定用户或模型。"""
    # 单独开关先于验票和付费网关；关闭简历不影响工作台或 Chat。
    if not settings.workspace_resume_review_enabled:
        raise AppError("workspace_resume_review_disabled", "简历润色暂未开放。", status_code=503)
    service = UnifiedAuthService(session, settings)
    service.require_main_write(request)
    login = await service.cookie_login(request)
    if login is None:
        raise AppError("workspace_ai_session_invalid", "请重新登录主站。", status_code=401)
    body = await ai_gateway.read_json_body(request, 64 * 1024)
    try:
        data = ResumePrompt.model_validate_json(body)
        if (
            not re.fullmatch(r"[a-f0-9]{64}", data.auth_epoch)
            or not data.prompt.strip()
            or len(data.prompt.encode()) > 8192
        ):
            raise ValueError
    except (ValidationError, ValueError):
        raise AppError(
            "workspace_ai_invalid_prompt", "审阅输入无效或超过大小上限。", status_code=422,
        ) from None
    epoch = service.state_for(login).auth_epoch
    if epoch is None or not hmac.compare_digest(epoch, data.auth_epoch):
        raise AppError("workspace_ai_session_invalid", "登录已退出或换号。", status_code=401)
    # 工具箱只使用当前 Cookie 会话和网关默认模型，不接受客户端指定模型或账号。
    claims = {
        "sub": str(login.user.id), "sid": str(login.session.id),
        "exp": int(login.expires_at.timestamp()),
    }
    return await stream_reply(settings, claims, data.prompt)
