"""圈子跨帖问答：检索、引用核验均不产生模型消费。"""

from fastapi import APIRouter, Request, Response

from app.api.v1.dependencies import SessionDep, SettingsDep, TokenDep
from app.api.v1.discussion import complete_forum_answer, default_forum_model
from app.core.exceptions import AppError
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.forum_answers import (
    ForumAnswer,
    ForumAsk,
    ForumEvidence,
    ForumQuestion,
    ForumSelection,
)
from app.services.forum_answers import changed, enough, make_prompt, recheck, retrieve, verify
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_ai import WorkspaceAi

router = APIRouter(prefix="/search", tags=["ai"])


@router.post("/ai-sources")
async def find_sources(
    data: ForumQuestion,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
) -> ApiResponse[ForumEvidence]:
    """问题不进入搜索 URL 或搜索日志。先返回可见原文；至少两个主题才查询模型策略。"""
    response.headers["Cache-Control"] = "private, no-store"
    login = await resolve_main_bearer_session(session, settings, token)
    try:
        evidence = await retrieve(session, login.user, data)
    except TimeoutError:
        raise AppError("search_timeout", "搜索暂时不可用", status_code=503) from None
    await session.close()
    if enough(evidence):
        try:
            make_prompt(data.question, evidence)
            evidence.model = await default_forum_model(WorkspaceAi(settings))
        except AppError as exc:
            # 游戏目录和引用都不截断；超预算时仍可免费查阅。
            if data.games and exc.code == "workspace_ai_request_too_large":
                return ApiResponse(data=evidence)
            # 仅模型策略不可用时仍可免费阅读来源，前端明确标注无法生成。
            if exc.code != "workspace_ai_unavailable":
                raise
        # 策略请求期间可能已撤权，在展示任何片段前再核验这组楼层。
        current = await resolve_main_bearer_session(session, settings, token)
        selection = ForumSelection(
            query=data,
            post_ids=[s.post_id for s in evidence.sources],
            game_ids=[g.id for g in evidence.games],
        )
        if (await recheck(session, current.user, selection)).revision != evidence.revision:
            raise changed()
    return ApiResponse(data=evidence)


@router.post("/ai-check")
async def check_sources(
    data: ForumSelection,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
) -> ApiResponse[str]:
    """复核候选或回答中的全部来源，仅返回版本，不请求模型或返回旧正文。"""
    response.headers["Cache-Control"] = "private, no-store"
    login = await resolve_main_bearer_session(session, settings, token)
    current = await recheck(session, login.user, data)
    return ApiResponse(data=current.revision)


@router.post("/ai-answer")
async def answer_question(
    data: ForumAsk,
    request: Request,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
) -> ApiResponse[ForumAnswer]:
    """单次确认仅用当前获准的引用回答；撤权、来源编辑或变更采纳状态均需重新选取。"""
    response.headers["Cache-Control"] = "private, no-store"

    async def read(reader: User) -> ForumEvidence:
        current = await recheck(session, reader, data.selection)
        if current.revision != data.revision or not enough(current):
            raise changed()
        return current

    raw, fresh = await complete_forum_answer(
        data,
        request,
        settings,
        session,
        token,
        read,
        lambda evidence: make_prompt(data.selection.query.question, evidence),
    )
    return ApiResponse(data=verify(raw, fresh))
