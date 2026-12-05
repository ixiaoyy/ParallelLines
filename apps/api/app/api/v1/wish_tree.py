"""共享许愿树：链接权限和浏览器权限只从请求头取得。"""

from collections.abc import AsyncGenerator, Awaitable, Callable
from logging import getLogger
from re import compile as regex

from fastapi import APIRouter, Request, Response
from fastapi.routing import APIRoute
from pydantic import ValidationError as SchemaError
from python_multipart.exceptions import MultipartParseError
from sqlalchemy.exc import SQLAlchemyError
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser
from starlette.requests import ClientDisconnect

from app.api.v1.dependencies import CurrentUserDep, OptionalCurrentUserDep, SessionDep, SettingsDep
from app.core.exceptions import AppError, NotFoundError, ValidationError
from app.schemas.common import ApiResponse
from app.schemas.wish_tree import (
    MAX_WISH_PHOTO_BYTES,
    WishItemCreate,
    WishItemId,
    WishItemPublic,
    WishTreeCreate,
    WishTreeMine,
    WishTreeParticipation,
    WishTreePublic,
)
from app.services.wish_tree import WishTreeService
from app.services.wish_tree_limit import limit_wish_guest_write
from app.services.wish_tree_photos import PHOTO_MEDIA_TYPE

SHARE_ID = regex(r"[a-f0-9]{32}")
VISITOR_ID = regex(r"[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}")
MAX_ITEM_FORM_BYTES = MAX_WISH_PHOTO_BYTES + 8192
logger = getLogger(__name__)


class WishTreeRoute(APIRoute):
    """隔离数据库异常；不把 SQL 参数中的信件、照片引用或分享码写进日志。"""

    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        handle = super().get_route_handler()

        async def guarded(request: Request) -> Response:
            try:
                return await handle(request)
            except SQLAlchemyError as exc:
                logger.error("wish_tree_database_error", extra={"error_type": type(exc).__name__})
                raise AppError(
                    "wish_tree_unavailable",
                    "许愿树暂时打不开，请稍后重试。",
                    status_code=503,
                ) from None

        return guarded


router = APIRouter(prefix="/wish-trees", tags=["wish-trees"], route_class=WishTreeRoute)


def _share_and_visitor(request: Request, *, write: bool = False) -> tuple[str, str | None]:
    share_id = request.headers.get("X-Wish-Share", "")
    visitor = request.headers.get("X-Wish-Visitor")
    if not SHARE_ID.fullmatch(share_id):
        raise NotFoundError("wish_tree_missing", "找不到这棵树，请检查分享链接。")
    if (visitor is not None and not VISITOR_ID.fullmatch(visitor)) or (write and not visitor):
        raise ValidationError("wish_visitor_missing", "未能确认这个浏览器，请重新打开页面。")
    return share_id, visitor


class _OversizeWishForm(MultiPartException):
    pass


async def _bounded_form_stream(request: Request) -> AsyncGenerator[bytes, None]:
    """无论是否带 Content-Length，都限制单次挂件请求体，超限时让表单解析器关闭临时文件。"""
    seen = 0
    try:
        async for chunk in request.stream():
            seen += len(chunk)
            if seen > MAX_ITEM_FORM_BYTES:
                raise _OversizeWishForm("Wish form is too large.")
            yield chunk
    except ClientDisconnect as exc:
        raise MultiPartException("Wish upload was interrupted.") from exc


@router.get("/mine", response_model=ApiResponse[WishTreeMine | None])
async def read_my_wish_tree(
    session: SessionDep,
    settings: SettingsDep,
    user: CurrentUserDep,
) -> ApiResponse[WishTreeMine | None]:
    """树主回到入口时可重新打开自己的树并复制链接。"""
    return ApiResponse(data=await WishTreeService(session, settings).mine(user.id))


@router.post("", response_model=ApiResponse[WishTreeMine])
async def create_wish_tree(
    payload: WishTreeCreate,
    session: SessionDep,
    settings: SettingsDep,
    user: CurrentUserDep,
) -> ApiResponse[WishTreeMine]:
    """登录后创建一棵树；已有时返回同一棵。"""
    return ApiResponse(data=await WishTreeService(session, settings).create(user.id, payload.title))


@router.post("/guest", response_model=ApiResponse[WishTreeMine])
async def create_guest_wish_tree(
    payload: WishTreeCreate, request: Request, session: SessionDep, settings: SettingsDep,
) -> ApiResponse[WishTreeMine]:
    """匿名创建或找回本浏览器的树；邀请链接只有分享码，不含建树凭据。"""
    visitor = request.headers.get("X-Wish-Visitor", "")
    if not VISITOR_ID.fullmatch(visitor):
        raise ValidationError("wish_visitor_missing", "无法确认创建浏览器，请重新打开页面。")
    await limit_wish_guest_write(settings, request)
    result = await WishTreeService(session, settings).create_guest(visitor, payload.title)
    return ApiResponse(data=result)


@router.get("/shared", response_model=ApiResponse[WishTreePublic])
async def read_shared_wish_tree(
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    user: OptionalCurrentUserDep,
) -> ApiResponse[WishTreePublic]:
    """持链接者免登录读取挂件，未到拆信日的正文不会序列化。"""
    share_id, visitor = _share_and_visitor(request)
    result = await WishTreeService(session, settings).snapshot(
        share_id,
        visitor,
        user.id if user else None,
    )
    return ApiResponse(data=result)


@router.patch("/shared", response_model=ApiResponse[WishTreePublic])
async def set_wish_tree_participation(
    payload: WishTreeParticipation,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    user: OptionalCurrentUserDep,
) -> ApiResponse[WishTreePublic]:
    """仅原账号或匿名创建浏览器能暂停和恢复参与。"""
    share_id, visitor = _share_and_visitor(request)
    result = await WishTreeService(session, settings).set_accepting(
        share_id,
        visitor,
        user.id if user else None,
        payload.accepting,
    )
    return ApiResponse(data=result)


@router.post(
    "/shared/items",
    response_model=ApiResponse[WishItemPublic],
)
async def add_shared_wish_item(
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    user: OptionalCurrentUserDep,
) -> ApiResponse[WishItemPublic]:
    """挂一件装饰、卡、信或照片；multipart 包含 item JSON 和可选的 photo 文件。"""
    share_id, visitor = _share_and_visitor(request, write=True)
    assert visitor is not None
    if not request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
        raise ValidationError("wish_item_invalid", "无法读取挂件，请重新提交。")
    length = request.headers.get("content-length")
    if length and length.isdigit() and int(length) > MAX_ITEM_FORM_BYTES:
        raise AppError("wish_photo_too_large", "照片不能超过 5 MB。", status_code=413)
    await limit_wish_guest_write(settings, request)
    try:
        form = await MultiPartParser(
            request.headers,
            _bounded_form_stream(request),
            max_files=1,
            max_fields=1,
            max_part_size=4096,
        ).parse()
    except _OversizeWishForm as exc:
        raise AppError("wish_photo_too_large", "照片不能超过 5 MB。", status_code=413) from exc
    except (MultiPartException, MultipartParseError) as exc:
        raise ValidationError("wish_item_invalid", "无法读取挂件，请重新提交。") from exc
    try:
        raw = form.get("item")
        photo = form.get("photo")
        if (
            not isinstance(raw, str)
            or (photo is not None and not isinstance(photo, UploadFile))
            or set(form) - {"item", "photo"}
        ):
            raise ValidationError("wish_item_invalid", "无法读取挂件，请重新提交。")
        try:
            draft = WishItemCreate.model_validate_json(raw)
        except SchemaError as exc:
            raise ValidationError("wish_item_invalid", "挂件内容或日期不符合要求。") from exc
        if photo is not None:
            await limit_wish_guest_write(settings, request, photo=True)
        result = await WishTreeService(session, settings).add_item(
            share_id,
            visitor,
            user.id if user else None,
            draft,
            photo,
        )
    finally:
        await form.close()
    return ApiResponse(data=result)


@router.get("/shared/items/{item_id}/photo")
async def read_wish_photo(
    item_id: WishItemId,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
) -> Response:
    """始终经链接权限提供单张照片，不重定向到公开资源。"""
    share_id, _ = _share_and_visitor(request)
    content = await WishTreeService(session, settings).read_photo(share_id, item_id)
    return Response(
        content,
        media_type=PHOTO_MEDIA_TYPE,
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.delete("/shared/items/{item_id}", response_model=ApiResponse[dict[str, str]])
async def remove_wish_item(
    item_id: WishItemId,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    user: OptionalCurrentUserDep,
) -> ApiResponse[dict[str, str]]:
    """允许树主和原浏览器摘下挂件，暂停时仍可摘下。"""
    share_id, visitor = _share_and_visitor(request, write=True)
    assert visitor is not None
    removed = await WishTreeService(session, settings).remove_item(
        share_id,
        visitor,
        user.id if user else None,
        item_id,
    )
    return ApiResponse(data={"id": removed})


@router.put(
    "/shared/items/{item_id}/light",
    response_model=ApiResponse[WishItemPublic],
)
async def light_wish_item(
    item_id: WishItemId,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    user: OptionalCurrentUserDep,
) -> ApiResponse[WishItemPublic]:
    """每个访客都可给同树中的挂件送光，无需登录，也不公开人气排行。"""
    share_id, visitor = _share_and_visitor(request, write=True)
    assert visitor is not None
    await limit_wish_guest_write(settings, request)
    result = await WishTreeService(session, settings).send_light(
        share_id,
        visitor,
        user.id if user else None,
        item_id,
    )
    return ApiResponse(data=result)
