"""什么动静：站内阅读、登录供稿和管理操作。"""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Header, Request, Response, UploadFile
from pydantic import BaseModel
from pydantic import ValidationError as InputError
from sqlalchemy import select

from app.api.v1.dependencies import CurrentUserDep, OptionalCurrentUserDep, SessionDep, SettingsDep
from app.core.exceptions import NotFoundError, ValidationError
from app.models.dongjing import DongjingInbox, DongjingItem
from app.schemas.common import ApiResponse
from app.schemas.dongjing import (
    DjChoice,
    DjDraft,
    DjFeed,
    DjLink,
    DjMail,
    DjManage,
    DjPublish,
    DjReaction,
    DjReport,
    DjReview,
    DjSubmission,
    Key,
    Number,
)
from app.services import dongjing as reading
from app.services import dongjing_editor as editor
from app.services.spam import SpamPreventionService


def private(response: Response) -> None:
    """阅读进度、未公开稿件和投票统计禁止进入共享缓存。"""
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/dongjing", tags=["dongjing"], dependencies=[Depends(private)])
admin_router = APIRouter(prefix="/admin/dongjing", tags=["admin"], dependencies=[Depends(private)])
Guest = Annotated[str, Header(alias="X-Dongjing-Visitor")]
Photo = Annotated[UploadFile | None, File()]


def parse_form[T: BaseModel](schema: type[T], data: str) -> T:
    """图片表单的 JSON 字段只按对应输入模型解析，不回显原始投稿。"""
    try:
        return schema.model_validate_json(data)
    except InputError as exc:
        raise ValidationError("invalid_material", "请核对期号、原帖链接和材料内容") from exc


@router.get("")
async def feed(
    session: SessionDep,
    user: OptionalCurrentUserDep,
    visitor: Guest = "",
    issue: Number | None = None,
) -> ApiResponse[DjFeed]:
    """默认最近一期；登录时返回认领摘要，不能查看访客原始记录。"""
    return ApiResponse(
        data=await reading.feed(
            session, user.id if user else None, reading.guest_digest(visitor), issue
        )
    )


@router.get("/favorites")
async def favorites(
    session: SessionDep, user: OptionalCurrentUserDep, visitor: Guest = ""
) -> ApiResponse[list[DjLink]]:
    """仅获取当前身份可回看的收藏。"""
    return ApiResponse(
        data=await reading.favorites(
            session, user.id if user else None, reading.guest_digest(visitor)
        )
    )


@router.get("/items/{item_id}/image")
async def image(item_id: Key, session: SessionDep, settings: SettingsDep) -> Response:
    """每次查看都核对发布状态，不生成永久公开地址。"""
    return Response(
        await editor.media(session, settings, item_id),
        media_type="image/webp",
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/react")
async def react(
    payload: DjReaction,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    user: OptionalCurrentUserDep,
    visitor: Guest = "",
) -> ApiResponse[bool]:
    """首次投票记入称号进度，改分只更新现有一票。"""
    await SpamPreventionService(session, settings).enforce_dongjing(request, user)
    await reading.react(session, user.id if user else None, reading.guest_digest(visitor), payload)
    return ApiResponse(data=True)


@router.post("/badge")
async def choose(
    payload: DjChoice,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    user: OptionalCurrentUserDep,
    visitor: Guest = "",
) -> ApiResponse[bool]:
    """佩戴、摘下或拒绝一个已解锁称号。"""
    await SpamPreventionService(session, settings).enforce_dongjing(request, user)
    await reading.choose(session, user.id if user else None, reading.guest_digest(visitor), payload)
    return ApiResponse(data=True)


@router.post("/claim")
async def claim(session: SessionDep, user: CurrentUserDep, visitor: Guest) -> ApiResponse[bool]:
    """显式合并当前设备记录，账号冲突票优先。"""
    await reading.claim(session, user.id, reading.guest_digest(visitor))
    return ApiResponse(data=True)


@router.get("/mine")
async def mine(session: SessionDep, user: CurrentUserDep) -> ApiResponse[list[DjMail]]:
    """只返回自己提交的稿件与处理结果。"""
    rows = await session.scalars(
        select(DongjingInbox)
        .where(DongjingInbox.user_id == user.id, DongjingInbox.kind == "submission")
        .order_by(DongjingInbox.id.desc())
    )
    return ApiResponse(data=[editor.mail_view(r) for r in rows])


@router.post("/submit")
async def submit(
    session: SessionDep,
    user: CurrentUserDep,
    settings: SettingsDep,
    request: Request,
    data: Annotated[str, Form()],
    image: Photo = None,
    replace_id: Key | None = None,
) -> ApiResponse[str]:
    """登录用户提交原帖链接或脱敏单图，传 replace_id 时仅能补本人待补件。"""
    body = parse_form(DjSubmission, data)
    guard = SpamPreventionService(session, settings)
    await guard.enforce_dongjing(request, user, inbox=True)
    if image:
        await guard.enforce_upload(request, current_user=user)
    return ApiResponse(data=await editor.submit(session, user, settings, body, image, replace_id))


@router.post("/withdraw/{mail_id}")
async def withdraw(mail_id: Key, session: SessionDep, user: CurrentUserDep) -> ApiResponse[bool]:
    """投稿者可立即停止自己供稿的展示。"""
    await editor.withdraw(session, user, mail_id)
    return ApiResponse(data=True)


@router.post("/report")
async def report(
    payload: DjReport,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    user: OptionalCurrentUserDep,
) -> ApiResponse[bool]:
    """举报公开条目，匿名举报不需要提供个人联系方式。"""
    await SpamPreventionService(session, settings).enforce_dongjing(request, user, inbox=True)
    item = await session.get(DongjingItem, payload.item_id)
    if not item or item.status != "published":
        raise NotFoundError()
    session.add(
        DongjingInbox(
            user_id=user.id if user else None,
            kind="report",
            item_id=item.id,
            note=payload.reason,
            source="",
        )
    )
    await session.commit()
    return ApiResponse(data=True)


@admin_router.get("")
async def manage(session: SessionDep, user: CurrentUserDep) -> ApiResponse[DjManage]:
    """管理员查看编排、收件与真实汇总。"""
    return ApiResponse(data=await editor.manage(session, user))


@admin_router.get("/images/{key_id}")
async def preview(
    key_id: Key,
    session: SessionDep,
    user: CurrentUserDep,
    settings: SettingsDep,
    mail: bool = False,
) -> Response:
    """管理专用图片预览，不跳转到 CDN。"""
    return Response(
        await editor.media(session, settings, key_id, mail=mail, editor=user),
        media_type="image/webp",
        headers={"Cache-Control": "private, no-store"},
    )


@admin_router.post("/review/{mail_id}")
async def review(
    mail_id: Key, payload: DjReview, session: SessionDep, user: CurrentUserDep
) -> ApiResponse[bool]:
    """处理投稿或举报，采纳后仍需单独发布。"""
    await editor.review(session, user, mail_id, payload)
    return ApiResponse(data=True)


@admin_router.post("/draft")
async def draft(
    session: SessionDep,
    user: CurrentUserDep,
    settings: SettingsDep,
    request: Request,
    data: Annotated[str, Form()],
    image: Photo = None,
    item_id: Key | None = None,
) -> ApiResponse[str]:
    """新建或修改未公开稿件。"""
    editor.require_editor(user)
    body = parse_form(DjDraft, data)
    if image:
        await SpamPreventionService(session, settings).enforce_upload(request, current_user=user)
    return ApiResponse(data=await editor.draft(session, user, settings, body, image, item_id))


@admin_router.post("/publish/{item_id}")
async def publish(
    item_id: Key, payload: DjPublish, session: SessionDep, user: CurrentUserDep
) -> ApiResponse[bool]:
    """发布或下架指定版本。"""
    await editor.publish(session, user, item_id, payload)
    return ApiResponse(data=True)
