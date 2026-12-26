"""按当前读者、当前楼层版本提供单帖归纳，模型结果不写入共享摘要。"""

import asyncio
import secrets
from collections.abc import Awaitable, Callable
from typing import Annotated

import httpx
from fastapi import APIRouter, Path, Request, Response
from redis.exceptions import RedisError

from app.api.v1 import workspace_ai
from app.api.v1.dependencies import SessionDep, SettingsDep, TokenDep
from app.core.exceptions import AppError
from app.models.user import User
from app.schemas.ai import ForumConfirmation
from app.schemas.common import ApiResponse
from app.services.discussion import (
    DiscussionAnswer,
    DiscussionPlan,
    DiscussionRequest,
    Snapshot,
    snapshot,
    verify_answer,
)
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_ai import WorkspaceAi, ai_content_policy, reviewed_reply, unavailable

router = APIRouter(tags=["ai"])
TopicId = Annotated[str, Path(pattern=r"^[1-9]\d{0,18}$")]


async def default_forum_model(broker: WorkspaceAi) -> str:
    """只读当前网关策略，不兑换计费票据。"""
    async with broker.client() as client:
        policy = await broker.models(client)
    return str(policy["default_model"])


@router.get("/topics/{topic_id}/ai-discussion")
async def discussion_plan(
    topic_id: TopicId,
    response: Response,
    settings: SettingsDep,
    session: SessionDep,
    token: TokenDep,
    preview: bool = False,
) -> ApiResponse[DiscussionPlan]:
    """预览显示可总结范围和默认模型；展示期复核不访问模型网关。"""
    response.headers["Cache-Control"] = "private, no-store"
    login = await resolve_main_bearer_session(session, settings, token)
    source = await snapshot(session, topic_id, login.user)
    await session.close()
    if preview and source.groups:
        source.plan.model = await default_forum_model(WorkspaceAi(settings))
    return ApiResponse(data=source.plan)


@router.post("/topics/{topic_id}/ai-discussion")
async def summarize_discussion(
    topic_id: TopicId,
    data: DiscussionRequest,
    request: Request,
    response: Response,
    settings: SettingsDep,
    session: SessionDep,
    token: TokenDep,
) -> ApiResponse[DiscussionAnswer]:
    """一次确认只生成一个片段，返回前重新核对本人会话及楼层版本。"""
    response.headers["Cache-Control"] = "private, no-store"

    async def read(reader: User) -> Snapshot:
        source = await snapshot(session, topic_id, reader)
        source.check(data.revision, data.part)
        return source

    raw, fresh = await complete_forum_answer(
        data, request, settings, session, token, read, lambda source: source.prompt(data.part)
    )
    return ApiResponse(data=verify_answer(raw, fresh, data.part))


async def complete_forum_answer[Sources](
    data: ForumConfirmation,
    request: Request,
    settings: SettingsDep,
    session: SessionDep,
    token: str,
    read: Callable[[User], Awaitable[Sources]],
    prompt: Callable[[Sources], str],
) -> tuple[str, Sources]:
    """共用一次性付费流程。read 在提交前后均校验当前读者和来源版本，返回重新核对的来源。"""
    if not data.confirmed:
        raise AppError("discussion_confirmation_required", "请重新确认。", status_code=422)
    claims = await workspace_ai._workspace_claims(session, settings, token)
    await session.close()
    broker = WorkspaceAi(settings)
    if data.model != await default_forum_model(broker):
        raise AppError("discussion_model_changed", "默认模型已变化，请重新确认。", status_code=409)
    owner = secrets.token_urlsafe(18)
    await broker.acquire(claims["sub"], owner)
    try:
        # 读取当前对象而非客户端提供的帖子。释放数据库连接再等待有副作用的上游调用。
        login = await resolve_main_bearer_session(session, settings, token)
        source = await read(login.user)
        await session.close()
        text = prompt(source)
        ai_content_policy().check_input(text)
        wire = workspace_ai._chat_payload(data.model, [{"role": "user", "content": text}])
        if await request.is_disconnected():
            raise AppError("workspace_ai_interrupted", "请求已取消。", status_code=502)
        # 与管理员助手相同，按账号和随机请求号标记一天。即使失败也不自动释放防重号。
        key = f"workspace:ai:discussion:{claims['sub']}:{data.request_id}"
        if not await broker.redis.set(key, "1", nx=True, ex=86400):
            raise AppError(
                "discussion_request_repeated", "请求已提交过，未重复调用模型。", status_code=409
            )
        async with (
            asyncio.timeout(45),
            workspace_ai._gateway_stream(broker, claims, wire) as upstream,
        ):
            raw = "".join([chunk async for chunk in reviewed_reply(upstream, require_stop=True)])
        # 生成过程中删帖、改文、撤销会话或变更可见性时，不把旧内容交还浏览器。
        current = await resolve_main_bearer_session(session, settings, token)
        return raw, await read(current.user)
    except RedisError:
        raise unavailable() from None
    except (httpx.HTTPError, TimeoutError):
        raise AppError(
            "workspace_ai_interrupted", "回答中断，未自动重试。", status_code=502
        ) from None
    finally:
        await broker.release(claims["sub"], owner)
