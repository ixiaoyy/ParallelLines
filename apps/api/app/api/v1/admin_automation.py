"""仅主站管理员可查看自动化任务，原后台任务接口和调度行为保持不变。"""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request, Response

from app.api.v1 import workspace_ai
from app.api.v1.admin_operations import task_router
from app.api.v1.dependencies import CurrentUserDep, SessionDep, SettingsDep, TokenDep
from app.core.exceptions import AppError, PermissionDeniedError
from app.core.permissions import is_admin
from app.models.background_job import BackgroundJobStatus
from app.schemas.admin_automation import RunDetail, RunPage
from app.schemas.automation_workflows import (
    CandidateItem,
    CandidatePage,
    CandidateReview,
    ReviewState,
    Source,
    WorkflowCapabilities,
    WorkflowDefinition,
    WorkflowDetail,
    WorkflowEdit,
    WorkflowInfo,
    WorkflowLaunch,
    WorkflowLaunchResult,
    WorkflowPage,
    WorkflowPreview,
    WorkflowRestore,
    WorkflowRevisionPage,
    WorkflowSwitch,
    WorkflowTrial,
)
from app.schemas.common import ApiResponse
from app.services import (
    automation_assistant,
    automation_engine,
    automation_jobs,
    automation_runs,
    automation_sources,
)
from app.services import automation_workflows as workflows
from app.services.automation_assistant import AutomationAssistantInput, AutomationAssistantOutput


def require_admin(response: Response, current_user: CurrentUserDep) -> None:
    """所有管理查询先复核当前角色，包含日志的响应禁止缓存。"""
    if not is_admin(current_user):
        raise PermissionDeniedError("admin_required", "Admin role required")
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(
    prefix="/admin/automation", tags=["admin"], dependencies=[Depends(require_admin)]
)
RunId = Annotated[int, Path(ge=1, le=2**63 - 1)]
Selector = Annotated[str | None, Query(max_length=64, pattern="^[a-z][a-z0-9_]*$")]


@router.get("/runs", response_model=ApiResponse[RunPage])
async def list_automation_runs(
    session: SessionDep,
    status: BackgroundJobStatus | None = None,
    queue: Selector = None,
    task: Selector = None,
    before: Annotated[int | None, Query(ge=1, le=2**63 - 1)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> ApiResponse[RunPage]:
    """按编号倒序查看任务。before 为上一页末项编号，状态指队列状态。"""
    return ApiResponse(
        data=await automation_runs.list_runs(
            session,
            status=status,
            queue=queue,
            task=task,
            before=before,
            limit=limit,
        )
    )


@router.get("/runs/{run_id}", response_model=ApiResponse[RunDetail])
async def get_automation_run(session: SessionDep, run_id: RunId) -> ApiResponse[RunDetail]:
    """只返回经筛选的运行摘要与事件，不返回原始载荷和异常。"""
    return ApiResponse(data=await automation_runs.get_run(session, str(run_id)))


@router.get("/sources", response_model=ApiResponse[WorkflowCapabilities])
async def list_sources(settings: SettingsDep) -> ApiResponse[WorkflowCapabilities]:
    """列出许可范围与开关，查询时不自动连接任何外部服务。"""
    return ApiResponse(data=automation_sources.capabilities(settings))


def require_enabled(settings: SettingsDep) -> None:
    """未确认新表可用时不访问它们，也不影响原队列记录的查看。"""
    if not settings.admin_automation_enabled:
        raise AppError("automation_disabled", "尚未启用流程管理", status_code=503)


operations = APIRouter(dependencies=[Depends(require_enabled)])
Cursor = Annotated[int | None, Query(ge=1, le=2**63 - 1)]
PageSize = Annotated[int, Query(ge=1, le=50)]


@operations.get("/workflows", response_model=ApiResponse[WorkflowPage])
async def list_workflows(
    session: SessionDep,
    before: Cursor = None,
    scheduled: bool | None = None,
    limit: PageSize = 25,
) -> ApiResponse[WorkflowPage]:
    """分页列出流程；scheduled=true 单独读取有每日排期的流程。"""
    return ApiResponse(data=await workflows.list_flows(session, before, scheduled, limit))


@operations.get("/workflows/{workflow_id}", response_model=ApiResponse[WorkflowDetail])
async def workflow_detail(session: SessionDep, workflow_id: RunId) -> ApiResponse[WorkflowDetail]:
    """返回一次编辑所需的当前定义和并发版本。"""
    row = await workflows.workflow(session, str(workflow_id))
    version = await workflows.revision(session, row.id, row.current_version)
    return ApiResponse(data=workflows.detail(row, version))


@operations.post("/workflows", response_model=ApiResponse[WorkflowDetail], status_code=201)
async def add_workflow(
    session: SessionDep,
    user: CurrentUserDep,
    body: WorkflowDefinition,
) -> ApiResponse[WorkflowDetail]:
    """创建停用状态的新流程，不发起任何任务。"""
    return ApiResponse(data=await workflows.save(session, user.id, body))


@operations.put("/workflows/{workflow_id}", response_model=ApiResponse[WorkflowDetail])
async def edit_workflow(
    session: SessionDep,
    user: CurrentUserDep,
    workflow_id: RunId,
    body: WorkflowEdit,
) -> ApiResponse[WorkflowDetail]:
    """保存新版本并暂停之前的排期，旧版本保留供复核。"""
    return ApiResponse(
        data=await workflows.save(
            session,
            user.id,
            body.definition,
            ident=str(workflow_id),
            expected=body.expected_version,
        )
    )


@operations.get(
    "/workflows/{workflow_id}/revisions", response_model=ApiResponse[WorkflowRevisionPage]
)
async def version_history(
    session: SessionDep,
    workflow_id: RunId,
    before: Cursor = None,
    limit: PageSize = 10,
) -> ApiResponse[WorkflowRevisionPage]:
    """按版本号倒序分页。"""
    return ApiResponse(data=await workflows.history(session, str(workflow_id), before, limit))


@operations.post("/workflows/{workflow_id}/restore", response_model=ApiResponse[WorkflowDetail])
async def restore_workflow(
    session: SessionDep,
    user: CurrentUserDep,
    workflow_id: RunId,
    body: WorkflowRestore,
) -> ApiResponse[WorkflowDetail]:
    """将同一流程的历史定义另存为最新停用版本。"""
    version = await workflows.revision(session, str(workflow_id), body.revision)
    return ApiResponse(
        data=await workflows.save(
            session,
            user.id,
            workflows.revision_info(version).definition,
            ident=str(workflow_id),
            expected=body.expected_version,
            restored_from=body.revision,
        )
    )


@operations.put("/workflows/{workflow_id}/schedule", response_model=ApiResponse[WorkflowInfo])
async def change_schedule(
    session: SessionDep,
    settings: SettingsDep,
    user: CurrentUserDep,
    workflow_id: RunId,
    body: WorkflowSwitch,
) -> ApiResponse[WorkflowInfo]:
    """明确启停指定版本的排期，不补跑历史任务。"""
    return ApiResponse(
        data=await workflows.set_schedule(session, settings, user.id, str(workflow_id), body)
    )


@operations.post("/preview", response_model=ApiResponse[WorkflowPreview])
async def preview_workflow(
    session: SessionDep,
    settings: SettingsDep,
    body: WorkflowTrial,
) -> ApiResponse[WorkflowPreview]:
    """由管理员主动试运行，只返回样本和逐节点计数，不保存候选。"""
    return ApiResponse(data=await automation_engine.preview(session, settings, body))


@operations.post(
    "/workflows/{workflow_id}/launch",
    response_model=ApiResponse[WorkflowLaunchResult],
    status_code=202,
)
async def launch_workflow(
    session: SessionDep,
    settings: SettingsDep,
    user: CurrentUserDep,
    workflow_id: RunId,
    body: WorkflowLaunch,
) -> ApiResponse[WorkflowLaunchResult]:
    """按管理员提交标识防重入队；202 仅表示请求已登记。"""
    return ApiResponse(
        data=await automation_jobs.launch(session, settings, user.id, str(workflow_id), body)
    )


@operations.post(
    "/runs/{run_id}/retry", response_model=ApiResponse[WorkflowLaunchResult], status_code=202
)
async def retry_workflow(
    session: SessionDep,
    settings: SettingsDep,
    user: CurrentUserDep,
    run_id: RunId,
) -> ApiResponse[WorkflowLaunchResult]:
    """仅为本模块允许恢复的运行另开批次，不复用通用队列的其他任务。"""
    return ApiResponse(data=await automation_jobs.retry(session, settings, user.id, str(run_id)))


@operations.get("/candidates", response_model=ApiResponse[CandidatePage])
async def list_candidates(
    session: SessionDep,
    status: ReviewState | None = None,
    source: Source | None = None,
    workflow_id: Cursor = None,
    job_id: Cursor = None,
    before: Cursor = None,
    limit: PageSize = 25,
) -> ApiResponse[CandidatePage]:
    """按流程、来源、运行或复核状态定位候选。"""
    return ApiResponse(
        data=await workflows.list_candidates(
            session,
            status=status,
            source=source,
            workflow_id=workflow_id,
            job_id=job_id,
            before=before,
            limit=limit,
        )
    )


@operations.put("/candidates/{candidate_id}", response_model=ApiResponse[CandidateItem])
async def review_candidate(
    session: SessionDep,
    user: CurrentUserDep,
    candidate_id: RunId,
    body: CandidateReview,
) -> ApiResponse[CandidateItem]:
    """记录内部复核结论，不修改原站业务对象。"""
    return ApiResponse(data=await workflows.review(session, user.id, str(candidate_id), body))


@operations.get("/assistant/model", response_model=ApiResponse[str])
async def assistant_model(session: SessionDep, settings: SettingsDep) -> ApiResponse[str]:
    """仅供确认界面读取默认模型，释放认证查询连接后再访问网关。"""
    await session.close()
    return ApiResponse(data=await workspace_ai.admin_assistant_model(settings))


@operations.post("/assistant", response_model=ApiResponse[AutomationAssistantOutput])
async def assistant(
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
    body: AutomationAssistantInput,
) -> ApiResponse[AutomationAssistantOutput]:
    """仅提供经验证的流程草案或解释，不拥有保存、调度、发布与修改权限。"""
    if not settings.admin_automation_ai_enabled:
        raise AppError("admin_assistant_disabled", "管理中心 AI 尚未启用。", status_code=503)
    text = automation_assistant.prompt(body)
    reply = await workspace_ai.complete_admin_advice(
        request,
        settings,
        session,
        token,
        model=body.model,
        text=text,
        request_id=body.request_id,
    )
    return ApiResponse(data=automation_assistant.parse(body.mode, reply))


router.include_router(operations)
router.include_router(task_router)
