"""挂在管理中心管理员鉴权下。没有 HTTP 认领、上报、脚本执行或命令代理。"""

from typing import Annotated

from fastapi import APIRouter, Path, Query

from app.api.v1.dependencies import CurrentUserDep, SessionDep, SettingsDep
from app.schemas.common import ApiResponse
from app.schemas.operations import Board, Decision, Request, SlotChange, Ticket
from app.services import operation_control as control
from app.services.operation_board import board

task_router = APIRouter()
Key = Annotated[str, Path(pattern="^[a-z0-9_]+$", max_length=64)]


@task_router.get("/tasks", response_model=ApiResponse[Board])
async def task_overview(session: SessionDep, settings: SettingsDep):
    """原任务状态不依赖启用控制权。"""
    return ApiResponse(data=await board(session, settings))


@task_router.get("/tasks/{key}/tickets", response_model=ApiResponse[list[Ticket]])
async def task_history(
    key: Key,
    session: SessionDep,
    settings: SettingsDep,
    before: Annotated[int | None, Query(ge=1, le=2**63 - 1)] = None,
):
    """逐页回看原执行者回执，每次最多 20 条加一条游标证据。"""
    return ApiResponse(data=await control.history(session, settings, key, before))


@task_router.post("/tasks/{key}/tickets", response_model=ApiResponse[Ticket])
async def request_operation(
    key: Key, body: Request, session: SessionDep, settings: SettingsDep, user: CurrentUserDep
):
    """固定动作申请；仅已确认的榜单刷新在当前请求执行。"""
    return ApiResponse(data=await control.submit(session, settings, key, user.id, body))


@task_router.put("/tickets/{ident}", response_model=ApiResponse[Ticket])
async def review_operation(
    ident: Annotated[int, Path(ge=1, le=2**63 - 1)],
    body: Decision,
    session: SessionDep,
    settings: SettingsDep,
    user: CurrentUserDep,
):
    """批准交接或撤回尚未领取的批次。"""
    return ApiResponse(
        data=await control.decide(
            session, settings, str(ident), user.id, body.decision == "approve"
        )
    )


@task_router.put("/tasks/{key}/slots", response_model=ApiResponse[int])
async def change_channel(
    key: Key, body: SlotChange, session: SessionDep, settings: SettingsDep, user: CurrentUserDep
):
    """只修改原内容执行器时段子集。"""
    return ApiResponse(data=await control.change_slots(session, settings, key, user.id, body))
