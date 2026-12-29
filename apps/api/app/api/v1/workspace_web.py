"""主站授权的网页材料入口。与模型代理、公开目录巡检和工作台私有转发分开。"""

from fastapi import APIRouter, Request
from pydantic import ValidationError

from app.api.v1.dependencies import FunctionSessionDep, SettingsDep, TokenDep
from app.api.workspace_contract import _PrivateWorkspaceRoute, read_workspace_json
from app.core.exceptions import AppError
from app.schemas.common import ApiResponse
from app.schemas.workspace_web import WebDocument, WebRead
from app.services.unified_auth import resolve_main_bearer_session
from app.services.web_material import read_public_page, reading_slot

router = APIRouter(
    prefix="/workspace/web-materials", tags=["workspace"], route_class=_PrivateWorkspaceRoute,
)


@router.post(
    "/read",
    response_model=ApiResponse[WebDocument],
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {"application/json": {"schema": WebRead.model_json_schema()}},
        }
    },
)
async def read_web_material(
    request: Request, settings: SettingsDep, session: FunctionSessionDep, token: TokenDep,
):
    """用本人会话读取一个已确认的公开地址，返回静态快照，不调用模型或持久化正文。"""
    try:
        data = WebRead.model_validate_json(await read_workspace_json(request))
    except ValidationError:
        raise AppError("web_invalid", "请检查网址是否完整。", status_code=422) from None
    login = await resolve_main_bearer_session(session, settings, token)
    user_id = login.user.id
    # 外部网络慢时及时归还登录复核的数据库连接。
    await session.close()
    async with reading_slot(settings.redis_url, user_id):
        return ApiResponse(data=await read_public_page(data.url))
