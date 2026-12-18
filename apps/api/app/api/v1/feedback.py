"""匿名只写，反馈的读取、截图和处理均走独立管理员接口。"""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Request, Response, UploadFile
from pydantic import ValidationError as InputError

from app.api.v1.dependencies import CurrentUserDep, SessionDep, SettingsDep
from app.core.exceptions import ValidationError
from app.schemas.common import ApiResponse
from app.schemas.feedback import (
    FeedbackCreate,
    FeedbackId,
    FeedbackInbox,
    FeedbackItem,
    FeedbackKind,
    FeedbackPage,
    FeedbackStatus,
    FeedbackUpdate,
)
from app.services import feedback
from app.services.spam import SpamPreventionService


def private(response: Response) -> None:
    """反馈和联系方式不得进入浏览器或共享缓存。"""
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/feedback", tags=["feedback"], dependencies=[Depends(private)])
admin_router = APIRouter(prefix="/admin/feedback", tags=["admin"], dependencies=[Depends(private)])


@router.post("")
async def send_feedback(
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    data: Annotated[str, Form()],
    image: Annotated[UploadFile | None, File()] = None,
) -> ApiResponse[bool]:
    """解析表单中的 JSON 和可选截图，不读取登录身份、访客 ID 或来源网址。"""
    try:
        body = FeedbackCreate.model_validate_json(data)
    except InputError as exc:
        raise ValidationError("invalid_feedback", "请检查反馈类型、内容和邮箱格式。") from exc
    await SpamPreventionService(session, settings).enforce_feedback(request)
    await feedback.submit(session, settings, body, image)
    return ApiResponse(data=True)


@admin_router.get("")
async def list_feedback(
    user: CurrentUserDep,
    session: SessionDep,
    status: FeedbackStatus | None = None,
    kind: FeedbackKind | None = None,
    page: FeedbackPage | None = None,
    before: FeedbackId | None = None,
) -> ApiResponse[FeedbackInbox]:
    """按状态、类型、来源和上一页游标返回私有反馈列表。"""
    return ApiResponse(data=await feedback.inbox(session, user, status, kind, page, before))


@admin_router.get("/{item_id}/image", response_class=Response)
async def read_feedback_image(
    item_id: FeedbackId, user: CurrentUserDep, session: SessionDep, settings: SettingsDep
) -> Response:
    """只按反馈编号返回已重新编码的 WebP，不跳转到公开地址。"""
    return Response(
        await feedback.screenshot(session, settings, user, item_id),
        media_type="image/webp",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@admin_router.put("/{item_id}")
async def handle_feedback(
    item_id: FeedbackId, body: FeedbackUpdate, user: CurrentUserDep, session: SessionDep
) -> ApiResponse[FeedbackItem]:
    """按版本保存处理结果和备注。"""
    return ApiResponse(data=await feedback.handle(session, user, item_id, body))
