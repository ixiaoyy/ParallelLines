"""个人空间的唯一 HTTP 合同。主站校验并转交，组合与独立入口复用业务处理。"""

from collections.abc import Callable
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.routing import APIRoute
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import as_utc_datetime
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.space import (
    SpaceCommentId,
    SpaceFeedScope,
    SpaceJournalCommentCreateRequest,
    SpaceJournalCommentPage,
    SpaceJournalCommentResponse,
    SpaceJournalCreateRequest,
    SpaceJournalItemResponse,
    SpaceJournalReactRequest,
    SpaceJournalUpdateRequest,
    SpaceLedgerCreateRequest,
    SpaceLedgerItemResponse,
    SpaceMyWorkspaceResponse,
    SpacePublicProfileResponse,
    SpaceSettingResponse,
    SpaceSettingUpdateRequest,
)


def encode_feed_cursor(entry: SpaceJournalItemResponse) -> str:
    """以本页末条动态的 UTC 创建时间和数字 ID 编码游标，保留微秒，避免同秒漏项。"""
    stamp = as_utc_datetime(entry.created_at).replace(tzinfo=None)
    return f"{stamp.isoformat()}Z|{entry.id}"


def build_router(
    get_session: Callable, current: Callable, optional: Callable,
    check_reply: Callable, *, route_class: type[APIRoute] = APIRoute,
) -> APIRouter:
    """复用原参数、依赖顺序和响应类型；每个入口显式绑定自己的会话、身份和评论审核。"""
    SessionDep = Annotated[AsyncSession, Depends(get_session)]
    CurrentUserDep = Annotated[User, Depends(current)]
    OptionalCurrentUserDep = Annotated[User | None, Depends(optional)]
    router = APIRouter(prefix="/space", tags=["space"], route_class=route_class)

    def space(session: AsyncSession):
        """只在本地处理请求时加载空间业务，转交入口不依赖其实现。"""
        from community_api.space.service import SpaceWorkspaceService

        return SpaceWorkspaceService(session)

    def comments(session: AsyncSession):
        """评论创建在入库前必须通过当前入口的风控检查。"""
        from community_api.space.comments import SpaceCommentService

        return SpaceCommentService(session, check_reply=check_reply)

    @router.get("/me", response_model=ApiResponse[SpaceMyWorkspaceResponse])
    async def get_my_space_workspace(
        session: SessionDep,
        response: Response,
        current_user: CurrentUserDep,
        month: Annotated[str | None, Query(pattern=r"^\d{4}-\d{2}$")] = None,
    ) -> ApiResponse[SpaceMyWorkspaceResponse]:
        # 工作区包含本人的私密记录和账单，不允许共享缓存或浏览器存储响应。
        response.headers["Cache-Control"] = "private, no-store"
        workspace = await space(session).get_my_workspace(current_user, month=month)
        return ApiResponse(data=workspace)

    @router.put("/settings", response_model=ApiResponse[SpaceSettingResponse])
    async def update_my_space_settings(
        payload: SpaceSettingUpdateRequest,
        session: SessionDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[SpaceSettingResponse]:
        settings = await space(session).update_settings(current_user.id, payload)
        return ApiResponse(data=settings)

    @router.post("/journals", response_model=ApiResponse[SpaceJournalItemResponse], status_code=201)
    async def create_journal_entry(
        payload: SpaceJournalCreateRequest,
        session: SessionDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[SpaceJournalItemResponse]:
        entry = await space(session).create_journal(current_user, payload)
        return ApiResponse(data=entry)

    @router.patch("/journals/{entry_id}", response_model=ApiResponse[SpaceJournalItemResponse])
    async def update_journal_entry(
        entry_id: str,
        payload: SpaceJournalUpdateRequest,
        session: SessionDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[SpaceJournalItemResponse]:
        entry = await space(session).update_journal(current_user, entry_id, payload)
        return ApiResponse(data=entry)

    @router.delete("/journals/{entry_id}", response_model=ApiResponse[bool])
    async def delete_journal_entry(
        entry_id: str,
        session: SessionDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[bool]:
        deleted = await space(session).delete_journal(current_user, entry_id)
        return ApiResponse(data=deleted)

    @router.post("/journals/{entry_id}/like", response_model=ApiResponse[SpaceJournalItemResponse])
    async def like_journal_entry(
        entry_id: str,
        session: SessionDep,
        viewer: OptionalCurrentUserDep = None,
    ) -> ApiResponse[SpaceJournalItemResponse]:
        entry = await space(session).like_journal(entry_id, viewer=viewer)
        return ApiResponse(data=entry)

    @router.post("/journals/{entry_id}/react", response_model=ApiResponse[SpaceJournalItemResponse])
    async def react_journal_entry(
        entry_id: str,
        payload: SpaceJournalReactRequest,
        session: SessionDep,
        viewer: OptionalCurrentUserDep = None,
    ) -> ApiResponse[SpaceJournalItemResponse]:
        entry = await space(session).react_journal(entry_id, payload.kind, viewer=viewer)
        return ApiResponse(data=entry)

    @router.get(
        "/journals/{entry_id}/comments", response_model=ApiResponse[SpaceJournalCommentPage]
    )
    async def list_journal_comments(
        entry_id: SpaceCommentId,
        session: SessionDep,
        response: Response,
        viewer: OptionalCurrentUserDep = None,
        before: SpaceCommentId | None = None,
    ) -> ApiResponse[SpaceJournalCommentPage]:
        """按 before 读取动态评论；每页最多 20 条，删除权限按访问者计算，不共享缓存。"""
        response.headers["Cache-Control"] = "private, no-store"
        page = await comments(session).list_comments(entry_id, viewer, before)
        return ApiResponse(data=page)

    @router.post(
        "/journals/{entry_id}/comments",
        response_model=ApiResponse[SpaceJournalCommentResponse],
        status_code=201,
    )
    async def create_journal_comment(
        entry_id: SpaceCommentId,
        payload: SpaceJournalCommentCreateRequest,
        request: Request,
        response: Response,
        session: SessionDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[SpaceJournalCommentResponse]:
        """登录后为指定动态发表文字评论，返回已保存的单条评论。"""
        response.headers["Cache-Control"] = "private, no-store"
        item = await comments(session).create_comment(
            entry_id, payload, current_user, request
        )
        return ApiResponse(data=item)

    @router.delete("/journals/{entry_id}/comments/{comment_id}", response_model=ApiResponse[bool])
    async def delete_journal_comment(
        entry_id: SpaceCommentId,
        comment_id: SpaceCommentId,
        response: Response,
        session: SessionDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[bool]:
        """评论作者或动态主人删除当前动态下的指定评论，成功返回 True。"""
        response.headers["Cache-Control"] = "private, no-store"
        deleted = await comments(session).delete_comment(entry_id, comment_id, current_user)
        return ApiResponse(data=deleted)

    @router.post("/ledger", response_model=ApiResponse[SpaceLedgerItemResponse], status_code=201)
    async def create_ledger_entry(
        payload: SpaceLedgerCreateRequest,
        session: SessionDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[SpaceLedgerItemResponse]:
        entry = await space(session).create_ledger_entry(current_user, payload)
        return ApiResponse(data=entry)

    @router.delete("/ledger/{entry_id}", response_model=ApiResponse[bool])
    async def delete_ledger_entry(
        entry_id: str,
        session: SessionDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[bool]:
        deleted = await space(session).delete_ledger_entry(current_user, entry_id)
        return ApiResponse(data=deleted)

    @router.get("/feed", response_model=ApiResponse[list[SpaceJournalItemResponse]])
    async def list_public_space_feed(
        session: SessionDep,
        response: Response,
        limit: Annotated[int, Query(ge=1, le=80)] = 30,
        viewer: OptionalCurrentUserDep = None,
        scope: SpaceFeedScope = "all",
        tag: Annotated[str | None, Query(min_length=1, max_length=32)] = None,
        cursor: Annotated[str | None, Query(min_length=1, max_length=64)] = None,
    ) -> ApiResponse[list[SpaceJournalItemResponse]]:
        """按关注、原始标签和双键游标读取动态，保留 data 数组；meta 只描述本页。"""
        response.headers["Cache-Control"] = "private, no-store"
        service = space(session)
        # 多读一条判断是否还有下一页；探测记录不出现在响应或已关注作者清单。
        feed = await service.list_public_feed(
            limit=limit + 1, viewer=viewer, scope=scope, tag=tag, cursor=cursor
        )
        page = feed[:limit]
        following_ids = await service.following_author_ids(page, viewer, scope)
        return ApiResponse(
            data=page,
            meta={
                "next_cursor": encode_feed_cursor(page[-1]) if len(feed) > limit else None,
                "following_author_ids": following_ids,
            },
        )

    @router.get("/users/{identifier}", response_model=ApiResponse[SpacePublicProfileResponse])
    async def get_public_user_space(
        identifier: str,
        session: SessionDep,
        response: Response,
        viewer: OptionalCurrentUserDep = None,
    ) -> ApiResponse[SpacePublicProfileResponse]:
        # 公开路径仍按当前访问者决定返回哪些记录，不能让其他会话复用响应。
        response.headers["Cache-Control"] = "private, no-store"
        profile = await space(session).get_public_user_space(identifier, viewer=viewer)
        return ApiResponse(data=profile)

    return router
