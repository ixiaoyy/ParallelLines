"""私人版本订阅的输入合同，不接受凭据、请求地址、历史记录或任意任务。"""

import re
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

_REPOSITORY = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}")


def _database_key(value: str) -> str:
    if int(value) >= 2**63:
        raise ValueError("invalid_research_key")
    return value


ResearchKey = Annotated[str, Field(pattern=r"^[1-9][0-9]{0,18}$"), AfterValidator(_database_key)]
ResearchStatus = Literal["active", "paused", "cancelled"]
ResearchAction = Literal["enable", "pause", "cancel"]
ResearchFinding = Literal[
    "queued", "running", "baseline", "unchanged", "changed", "already_seen",
    "source_unread", "quota_exhausted", "obsolete",
]
ResearchEmailState = Literal[
    "not_requested", "queued", "sending", "accepted", "skipped", "unknown",
]
SourceIssue = Literal[
    "missing", "rate_limited", "restricted", "redirect", "unreachable",
    "timed_out", "oversize", "invalid_release", "interrupted",
]


def repository_key(value: str) -> str:
    """以规范的 owner/repository 为来源键；不接收 URL 或编码后的路径。"""
    key = value.strip()
    if not _REPOSITORY.fullmatch(key) or key.rsplit("/", 1)[1] in {".", ".."}:
        raise ValueError("invalid_public_github_repository")
    return key.lower()


class ResearchSchedule(BaseModel):
    """固定在用户选定的时区和钟点；每周时使用 ISO 星期 1–7。"""

    model_config = ConfigDict(extra="forbid", frozen=True)

    frequency: Literal["daily", "weekly"] = "weekly"
    weekday: int | None = Field(default=1, strict=True, ge=1, le=7)
    local_time: str = Field(default="09:00", pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    timezone: str = Field(default="Asia/Shanghai", max_length=64)

    @field_validator("timezone")
    @classmethod
    def validate_zone(cls, value: str) -> str:
        """拒绝未知时区，避免计划悄悄按服务器时区运行。"""
        if not re.fullmatch(r"[A-Za-z0-9_+-]+(?:/[A-Za-z0-9_+-]+)*", value):
            raise ValueError("invalid_timezone")
        try:
            ZoneInfo(value)
        except (ValueError, ZoneInfoNotFoundError) as exc:
            raise ValueError("invalid_timezone") from exc
        return value

    @model_validator(mode="after")
    def validate_weekday(self) -> "ResearchSchedule":
        """每天不接受星期；每周必须显式给出合法星期。"""
        if (self.frequency == "weekly") != (self.weekday is not None):
            raise ValueError("invalid_schedule_weekday")
        return self


class ResearchSubscriptionPlan(BaseModel):
    """每条订阅一份公开仓库；次数额度不是货币，不配置模型或付费渠道。"""

    model_config = ConfigDict(extra="forbid", frozen=True)

    repository: str = Field(max_length=140)
    schedule: ResearchSchedule = Field(default_factory=ResearchSchedule)
    checks_per_month: int = Field(default=5, strict=True, ge=0, le=31)
    delivery: Literal["inbox", "inbox_email"] = "inbox"

    @field_validator("repository")
    @classmethod
    def validate_repository(cls, value: str) -> str:
        """限制为公开源的仓库标识，并统一账号内去重所用大小写。"""
        return repository_key(value)


class CreateResearchSubscription(BaseModel):
    """创建或重新登记时只接收计划，外部账号、基线和邮箱均不可由正文指定。"""

    model_config = ConfigDict(extra="forbid")
    plan: ResearchSubscriptionPlan


class EditResearchSubscription(CreateResearchSubscription):
    """修改计划须提供用户正在编辑的版本；由记录层做比较和写入。"""

    expected_revision: ResearchKey


class ChangeResearchSubscription(BaseModel):
    """暂停、启用和取消为显式操作；不接受客户端自填下一次触发点。"""

    model_config = ConfigDict(extra="forbid")
    expected_revision: ResearchKey
    action: ResearchAction


class ResearchReleaseView(BaseModel):
    """来源解析器已核实的公开发布信息，不返回正文、令牌或内部编号。"""

    tag: str
    published_at: AwareDatetime
    url: str


class ResearchSubscriptionView(BaseModel):
    """工作台唯一可见的本人计划快照；不下发邮箱地址或队列载荷。"""

    id: ResearchKey
    revision: ResearchKey
    status: ResearchStatus
    plan: ResearchSubscriptionPlan
    next_at: AwareDatetime | None
    checks_used: int = Field(ge=0, le=31)
    latest: ResearchReleaseView | None


class ResearchSubscriptionList(BaseModel):
    """账号级邮箱渠道可用性只给布尔值。"""

    items: list[ResearchSubscriptionView]
    email_available: bool


class ResearchReceiptView(BaseModel):
    """私人履约记录，区分来源查询结果与邮件结果。"""

    id: ResearchKey
    scheduled_at: AwareDatetime
    checked_at: AwareDatetime | None
    finding: ResearchFinding
    source_issue: SourceIssue | None
    previous: ResearchReleaseView | None
    release: ResearchReleaseView | None
    email: ResearchEmailState
    email_at: AwareDatetime | None

    @model_validator(mode="after")
    def validate_source_issue(self) -> "ResearchReceiptView":
        """未读必须带原因，不能作为正常无变化记录导出。"""
        if (self.finding == "source_unread") != (self.source_issue is not None):
            raise ValueError("invalid_source_issue")
        return self


class ResearchReceiptPage(BaseModel):
    """单次读取至多 30 条；空页不继续向前翻。"""

    items: list[ResearchReceiptView] = Field(max_length=30)
    next_before_id: ResearchKey | None

    @model_validator(mode="after")
    def validate_cursor(self) -> "ResearchReceiptPage":
        if self.next_before_id is not None and not self.items:
            raise ValueError("invalid_receipt_cursor")
        return self
