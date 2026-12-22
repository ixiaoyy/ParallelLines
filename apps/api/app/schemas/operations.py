"""任务总览只传稳定类型与数字摘要。外部观测不接受 URL、日志和命令。"""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from app.schemas.admin_automation import RunSummary
from app.schemas.automation_workflows import Source

Slot = Literal["10:00", "14:00", "18:00"]
Batch = Annotated[str, Field(pattern=r"^[a-z0-9][a-z0-9._-]{0,79}$")]
Revision = Annotated[str, Field(pattern=r"^[0-9a-f]{7,64}$")]
Result = Literal["succeeded", "failed", "skipped"]
Mode = Literal[
    "channel", "interval", "event", "host", "offline", "project", "cache", "source", "retired"
]
Action = Literal["review", "prepare", "publish", "rollback", "repair", "refresh"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Observation(Input):
    status: Literal[
        "enabled", "disabled", "running", "pending", "healthy", "failed", "unknown", "succeeded"
    ]
    last_at: AwareDatetime | None = None
    next_at: AwareDatetime | None = None
    revision: Revision | None = None
    run: Annotated[str, Field(pattern=r"^[1-9][0-9]{0,18}$")] | None = None


class Report(Input):
    origin: Literal["host", "actions", "desktop"]
    observed_at: AwareDatetime
    items: dict[str, Observation] = Field(min_length=1, max_length=100)


class Receipt(Input):
    result: Result
    count: int | None = Field(default=None, ge=0, le=10**9, strict=True)
    revision: Revision | None = None
    run: Annotated[str, Field(pattern=r"^[1-9][0-9]{0,18}$")] | None = None


class Request(Input):
    batch: Batch
    action: Action


class Decision(Input):
    decision: Literal["approve", "cancel"]


class SlotChange(Input):
    version: int = Field(ge=0, strict=True)
    slots: list[Slot] = Field(max_length=3)

    @model_validator(mode="after")
    def unique_slots(self):
        """空列表暂停，重复时段不归并。"""
        if len(set(self.slots)) != len(self.slots):
            raise ValueError("重复时段")
        return self


class Ticket(BaseModel):
    id: str
    task: str
    batch: str
    action: Action
    job_id: str | None = None
    status: str
    created_at: datetime
    claimed_at: datetime | None
    finished_at: datetime | None
    receipt: Receipt | None


class Entry(BaseModel):
    key: str
    label: str
    group: str
    owner: str
    entry: str
    mode: Mode
    note: str
    schedule: str
    source: Source | None = None
    task: str | None = None
    actions: list[Action] = Field(default_factory=list)
    origin: Literal["host", "actions", "desktop"] | None = None
    version: int = 0
    slots: list[Slot] | None = None
    controlled: bool = False
    next_at: datetime | None = None
    heartbeat: datetime | None = None
    stale: bool = False
    observation: Observation | None = None
    latest: RunSummary | None = None
    ticket: Ticket | None = None


class Board(BaseModel):
    enabled: bool
    generated_at: datetime
    items: list[Entry]
    slots: list[Slot]
    network: bool
