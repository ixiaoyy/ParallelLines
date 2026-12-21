"""管理中心的只读任务投影。不复用含自由文本、凭据或任意 JSON 的管理响应。"""

from datetime import datetime

from pydantic import BaseModel

from app.schemas.automation_workflows import WorkflowStep


class RunSummary(BaseModel):
    id: str
    queue: str
    task: str
    status: str
    channel: str | None
    attempts: int
    max_attempts: int
    created_at: datetime
    run_at: datetime
    locked_at: datetime | None
    finished_at: datetime | None
    outcome: str | None
    reason: str | None
    topic_id: str | None
    workflow_id: str | None
    workflow_version: int | None
    trigger: str | None
    metrics: dict[str, int]


class RunPage(BaseModel):
    items: list[RunSummary]
    next_before: str | None


class RunEvent(BaseModel):
    id: str
    event: str
    at: datetime
    attempt: int | None
    reason: str | None
    retry_at: datetime | None


class RunDetail(BaseModel):
    run: RunSummary
    events: list[RunEvent]
    older_events_omitted: bool
    steps: list[WorkflowStep]
