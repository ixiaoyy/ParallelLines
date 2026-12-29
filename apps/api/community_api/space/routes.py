"""主站只在此装配个人空间，保留原 OAuth2 依赖、匿名规则和评论限频。"""

import os
from urllib.parse import quote

from fastapi import Request, Response
from fastapi.routing import APIRoute
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.dependencies import get_current_user, get_optional_current_user
from app.db.session import get_session
from app.models.user import User
from app.schemas.space import SpaceJournalCommentCreateRequest
from app.services.spam import SpamPreventionService
from community_api import PROJECT_MODE, SOCKET_PATH
from community_api.bridge import PrivateBridge, handoff_refusal, send_private
from community_api.space.endpoints import build_router


async def check_reply(
    session: AsyncSession, request: Request, user: User, payload: SpaceJournalCommentCreateRequest
) -> None:
    """原来源、用户和正文只经过一次主站风控；频控会提交，必须早于动态锁。"""
    await SpamPreventionService(session).enforce_reply(
        request, current_user=user, raw_md=payload.content
    )


class SpaceBridgeRoute(PrivateBridge, APIRoute):
    """保留主站全部参数和依赖校验，仅在明确交接后替换处理器。"""

    @staticmethod
    async def forward(request: Request, values: dict) -> Response:
        """只传主站已核实的账号 ID；不传令牌、来路身份头、IP 或未声明的查询串。"""
        session = values["session"]
        user = values.get("current_user", values.get("viewer"))
        headers = {"x-space-uid": user.id} if user is not None else {}
        payload = values.get("payload")
        if isinstance(payload, SpaceJournalCommentCreateRequest):
            # 限频本身会提交，确认接管后才执行；不因服务尚未接管扣掉用户的评论额度。
            denied = handoff_refusal(SOCKET_PATH)
            if denied is not None:
                return denied
            await check_reply(session, request, values["current_user"], payload)
            headers["x-space-reply"] = "checked"
        await session.close()
        params = {
            key: values[key] for key in ("month", "before", "limit", "scope", "tag", "cursor")
            if values.get(key) is not None
        }
        # 原路由已经匹配；重新编码标识符中的保留字符，避免被解析为查询或父级目录。
        path = quote(request.scope["path"], safe="/").replace(".", "%2E")
        if not path.startswith("/api/v1/space/"):
            return Response(status_code=404)
        return await send_private(
            request, path=path, headers=headers, params=params,
            # 保留 PATCH 中省略、显式 null、空串与 false 的区别。
            body=await request.body() if payload is not None else b"",
        )


def select_route() -> type[APIRoute]:
    """缺省仍由组合入口执行，配置错误时禁止猜测或者切换后重放。"""
    mode = os.environ.get("COMMUNITY_TRANSPORT", "embedded")
    if PROJECT_MODE:
        if mode != "embedded":
            raise RuntimeError("overlapping_community_handoffs")
        return SpaceBridgeRoute
    if mode == "embedded":
        return APIRoute
    if mode == "socket":
        return SpaceBridgeRoute
    raise RuntimeError("invalid_space_transport")


router = build_router(
    get_session, get_current_user, get_optional_current_user, check_reply,
    route_class=select_route(),
)
