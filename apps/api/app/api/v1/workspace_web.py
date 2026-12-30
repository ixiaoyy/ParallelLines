"""网页材料原域入口。平台负责认证和账号限额，工作台可独立接管匿名读取。"""

import httpx
from fastapi import APIRouter, Request
from pydantic import ValidationError

from app.api.desk_private import post_json, selected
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
READ_ERRORS = {
    "web_invalid": 422, "web_not_public": 422, "web_restricted": 422,
    "web_material_large": 413, "web_material_empty": 422, "web_timeout": 504,
}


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
        # 只发重新序列化的 URL。覆盖 50 万单元格、10 万字符及 JSON 结构开销，不截断材料。
        try:
            if selected("desk-reader.active", b"read-v1\n"):
                result = await post_json(
                    "web/v1/read", data.model_dump_json().encode(), READ_ERRORS,
                    deadline=18, max_reply=4 * 1024**2,
                )
                return ApiResponse(data=WebDocument.model_validate(result, strict=True))
        except (httpx.TimeoutException, TimeoutError):
            raise AppError("web_timeout", "网页读取超时，请稍后重试。", status_code=504) from None
        except (OSError, httpx.HTTPError, ValueError, TypeError, KeyError):
            raise AppError(
                "web_unavailable", "无法完成处理，请重新选择文件或重试。", status_code=503,
            ) from None
        # 只有未交接或显式撤回才会执行平台原实现。读取失败绝不换服务再访问一次。
        return ApiResponse(data=await read_public_page(data.url))
