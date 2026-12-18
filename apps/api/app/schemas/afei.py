"""公共接口刻意不包含账号标识和私人流水。"""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

Action = Literal[
    "feed_noodles",
    "feed_fruit",
    "encourage",
    "play",
    "study",
    "exercise",
    "work",
    "sleep",
    "feast",
    "book",
    "startup",
]


class AfeiRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: UUID
    action_type: Action


class AfeiAccount(BaseModel):
    """金额均为虚拟分，周收支从上次房租结算日算起。"""

    job: str
    wage: int
    interview: str | None
    shifts: int
    worked_minutes: int
    paid_today: bool
    study_sessions: int
    startup_stage: int
    income: int
    expense: int
    rent: int
    rent_in_days: int
    arrears: int
    cat_story: str


class AfeiSnapshot(BaseModel):
    version: int
    server_time: datetime
    age_days: int
    attributes: dict[str, int]
    balance: int
    occupation: str
    account: AfeiAccount
    current_action: str
    action_line: str
    last_tick_at: datetime
    recovering: bool
    action_started_at: datetime
    action_ends_at: datetime | None
    cat_stage: int
    latest_event_id: int


class AfeiMe(BaseModel):
    quota_date: date
    remaining: int
    daily_limit: int
    active_days: int
    interaction_count: int


class AfeiEntry(BaseModel):
    id: int
    action: str
    content: str
    effects: dict[str, int]
    occurred_at: datetime
    cost: int | None = None
    expires_at: datetime | None = None


class AfeiPage(BaseModel):
    items: list[AfeiEntry]
    next_cursor: int | None


class AfeiResult(BaseModel):
    world: AfeiSnapshot
    me: AfeiMe
    receipt: AfeiEntry
    replayed: bool


class AfeiUpdate(BaseModel):
    version: int
    server_time: datetime
    world: AfeiSnapshot | None
