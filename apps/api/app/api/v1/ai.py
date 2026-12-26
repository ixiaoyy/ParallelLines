from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Body, Request, Response
from pydantic import StringConstraints

from app.api.v1.dependencies import (
    CurrentUserDep,
    OptionalCurrentUserDep,
    SessionDep,
    SettingsDep,
    TokenDep,
)
from app.api.v1.discussion import complete_forum_answer, default_forum_model
from app.models.user import User
from app.schemas.ai import (
    ModerationAdviceRequest,
    ModerationAdviceResponse,
    SimilarComparison,
    SimilarPlan,
    SimilarResult,
    SimilarSelection,
    SimilarTopicResponse,
    SimilarTopicsRequest,
    TopicAiSummaryResponse,
)
from app.schemas.common import ApiResponse
from app.services.ai import AiAssistantService
from app.services.forum_answers import changed
from app.services.forum_writing import (
    WritingExcerpt,
    WritingRequest,
    WritingResult,
    verify_advice,
    writing_revision,
)
from app.services.similar_topics import (
    Comparison,
    check_versions,
    read_comparison,
    verify_comparison,
)
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_ai import WorkspaceAi

router = APIRouter(tags=["ai"])


@router.get(
    "/topics/{topic_id}/ai-summary",
    response_model=ApiResponse[TopicAiSummaryResponse],
    # 已登录时按本人过滤；仍允许匿名读取与当前公开正文一致的规则摘要。
    openapi_extra={"security": [{}]},
)
async def get_topic_ai_summary(
    topic_id: str,
    session: SessionDep,
    current_user: OptionalCurrentUserDep,
    response: Response,
) -> ApiResponse[TopicAiSummaryResponse]:
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(
        data=await AiAssistantService(session).get_topic_summary(topic_id, current_user)
    )


@router.post(
    "/topics/{topic_id}/ai-summary/refresh",
    response_model=ApiResponse[TopicAiSummaryResponse],
)
async def refresh_topic_ai_summary(
    topic_id: str,
    session: SessionDep,
    current_user: CurrentUserDep,
    response: Response,
) -> ApiResponse[TopicAiSummaryResponse]:
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(
        data=await AiAssistantService(session).refresh_topic_summary(topic_id, current_user)
    )


@router.post(
    "/ai/similar-topics",
    response_model=ApiResponse[list[SimilarTopicResponse]],
    openapi_extra={"security": [{}]},
)
async def suggest_similar_topics(
    payload: SimilarTopicsRequest,
    session: SessionDep,
    current_user: OptionalCurrentUserDep,
    response: Response,
) -> ApiResponse[list[SimilarTopicResponse]]:
    """可匿名读取当前公开主题，已登录时同时执行个人屏蔽与忽略过滤。"""
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(
        data=await AiAssistantService(session).suggest_similar_topics(payload, current_user)
    )


@router.post("/ai/similar-topics/check")
async def check_similar_topics(
    ids: Annotated[
        list[Annotated[str, StringConstraints(pattern=r"^[1-9][0-9]{0,18}$")]],
        Body(min_length=1, max_length=10),
    ],
    session: SessionDep,
    current_user: CurrentUserDep,
    response: Response,
) -> ApiResponse[dict[str, str]]:
    """仅核对已有推荐的版本，既不上传草稿也不调用模型。"""
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(data=await check_versions(session, current_user, ids))


@router.post("/ai/similar-topics/preview")
async def preview_comparison(
    payload: SimilarSelection,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
    response: Response,
) -> ApiResponse[SimilarPlan]:
    """先锁定两个标题、可见节选和模型，预览不申请计费票据。"""
    response.headers["Cache-Control"] = "private, no-store"
    login = await resolve_main_bearer_session(session, settings, token)
    source = await read_comparison(session, login.user, payload)
    await session.close()
    model = await default_forum_model(WorkspaceAi(settings))
    return ApiResponse(
        data=SimilarPlan(reader_id=login.user.id, revision=source.revision, model=model)
    )


@router.post("/ai/similar-topics/compare")
async def compare_questions(
    payload: SimilarComparison,
    request: Request,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
) -> ApiResponse[SimilarResult]:
    """只处理读者确认的一篇，不代发、不修改草稿。"""
    response.headers["Cache-Control"] = "private, no-store"

    async def read(reader: User) -> Comparison:
        source = await read_comparison(session, reader, payload.selection)
        if source.revision != payload.revision:
            raise changed()
        return source

    raw, fresh = await complete_forum_answer(
        payload, request, settings, session, token, read, Comparison.prompt
    )
    return ApiResponse(data=verify_comparison(raw, fresh))


@router.post("/ai/writing/preview")
async def preview_writing(
    payload: WritingExcerpt,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
) -> ApiResponse[SimilarPlan]:
    """只向网关读取模型策略，不发送原段。"""
    response.headers["Cache-Control"] = "private, no-store"
    login = await resolve_main_bearer_session(session, settings, token)
    revision = await writing_revision(session, login.user, payload)
    await session.close()
    model = await default_forum_model(WorkspaceAi(settings))
    return ApiResponse(data=SimilarPlan(reader_id=login.user.id, revision=revision, model=model))


@router.post("/ai/writing/advice")
async def review_writing(
    payload: WritingRequest,
    request: Request,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
) -> ApiResponse[WritingResult]:
    """本人确认后单次检查，不调用保存或发布接口。"""
    response.headers["Cache-Control"] = "private, no-store"

    async def read(reader: User) -> WritingExcerpt:
        if await writing_revision(session, reader, payload.selection) != payload.revision:
            raise changed()
        return payload.selection

    raw, _ = await complete_forum_answer(
        payload, request, settings, session, token, read, WritingExcerpt.prompt
    )
    return ApiResponse(data=verify_advice(raw, payload))


@router.post("/ai/moderation-advice", response_model=ApiResponse[ModerationAdviceResponse])
async def moderation_ai_advice(
    payload: ModerationAdviceRequest,
    session: SessionDep,
    current_user: CurrentUserDep,
) -> ApiResponse[ModerationAdviceResponse]:
    return ApiResponse(
        data=await AiAssistantService(session).moderation_advice(payload, current_user)
    )
