"""公共接口刻意不包含账号标识和私人流水。"""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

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
    "shim_desk",
    "add_blanket",
    "tend_plant",
]

PropKey = Literal[
    "desk",
    "bookshelf",
    "badge",
    "cat_box",
    "pot",
    "rent_notice",
    "chair",
    "parcel",
    "plant",
]


ResidenceKind = Literal["studio", "sunny"]
ContactKey = Literal["neighbor", "clerk", "landlord"]


class AfeiContact(BaseModel):
    """阿废在出租屋之外认识的熟人。"""

    key: ContactKey
    name: str
    stage: int
    last_line: str


class AfeiChapter(BaseModel):
    """阿废人生履历里的重大章节。"""

    code: str
    title: str
    summary: str
    day: int
    event_id: int | None = None


class AfeiRoomProp(BaseModel):
    """房间里由真实生活事件驱动的物件状态，供 2D/3D 场景与历史回看共用。"""

    key: PropKey
    label: str
    state: str
    event_id: int | None = None
    updated_at: datetime | None = None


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
    room_props: dict[PropKey, AfeiRoomProp] = Field(default_factory=dict)
    residence: ResidenceKind = "studio"
    contacts: list[AfeiContact] = Field(default_factory=list)
    chapters: list[AfeiChapter] = Field(default_factory=list)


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


class AfeiPropEvent(BaseModel):
    """点击房间物件时回看的真实历史事件。"""

    prop: AfeiRoomProp
    event: AfeiEntry | None = None


AwayKind = Literal["suggestion_echo", "milestone", "story"]
DecisionOutcome = Literal["followed", "resisted", "interrupted"]


class AfeiAwayItem(BaseModel):
    kind: AwayKind
    event_id: int | None = None
    occurred_at: datetime
    content: str
    prop_key: PropKey | None = None
    outcome: DecisionOutcome | None = None
    suggested_action: str | None = None


class AfeiAwaySummary(BaseModel):
    """「你不在的时候」缺席简报；风平浪静时 should_show 为 False。"""

    should_show: bool
    since_version: int | None = None
    current_version: int
    away_hours: float
    items: list[AfeiAwayItem]
    quiet_line: str | None = None


class AfeiPrivateMemoryUpdate(BaseModel):
    """用户主动允许阿废记住的称呼与短备注；可随时修改或清空。"""

    model_config = ConfigDict(extra="forbid")
    nickname: str | None = Field(default=None, max_length=20)
    note: str | None = Field(default=None, max_length=120)


class AfeiPrivateMemory(BaseModel):
    """仅向当前登录用户本人展示的记忆面板，绝不跨账号暴露。"""

    nickname: str | None = None
    note: str | None = None
    updated_at: datetime | None = None
    impression_summary: str | None = None


class AfeiLifeRecap(BaseModel):
    """V1.0 长期人生实验公开回放档案。"""

    age_days: int
    residence: ResidenceKind
    occupation: str
    job_title: str
    balance: int
    shifts: int
    study_sessions: int
    cat_stage: int
    active_prop_count: int
    room_props: dict[PropKey, AfeiRoomProp]
    contacts: list[AfeiContact]
    chapters: list[AfeiChapter]
    highlights: list[AfeiEntry]
