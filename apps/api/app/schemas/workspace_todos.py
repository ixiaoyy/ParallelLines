"""只接收已确认的清单和日程；设备端点、投递收据各走独立边界。"""

from datetime import date, datetime
from typing import Annotated, Literal, Self
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.push import PushSubscriptionRequest

Key = Annotated[str, Field(pattern=r"^[a-z0-9-]{1,64}$")]
Clock = Annotated[str, Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")]
Moment = Annotated[str, Field(pattern=r"^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$")]
Advance = Annotated[int, Field(ge=0, le=10080)]
PUSH_HOSTS = {
    "fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com",
}


def push_url_allowed(url: str) -> bool:
    """只向浏览器厂商的 HTTPS 投递地址发送，拒绝自定义端口、认证信息和重定向入口。"""
    parsed = urlsplit(url)
    host = parsed.netloc
    return (
        parsed.scheme == "https" and not parsed.fragment and bool(parsed.path)
        and (host in PUSH_HOSTS or (
            host.endswith(".notify.windows.com") and parsed.hostname == host
            and host.isascii() and all(c.isalnum() or c in ".-" for c in host)
        ))
    )


class PrivateModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


def _day(value: object) -> date:
    """只接受本地日历日，禁止数字被转换为 Unix 时间。"""
    if isinstance(value, date):
        return value
    if not isinstance(value, str) or len(value) != 10:
        raise ValueError("invalid date")
    return date.fromisoformat(value)


class CloudTodo(PrivateModel):
    id: Key
    day: date
    content: str = Field(min_length=1, max_length=2000)
    note: str = Field(default="", max_length=4000)
    time: Clock | None = None
    repeat: Literal["none", "daily", "weekly", "monthly"] = "none"
    reminders: list[Advance | Moment] = Field(default_factory=list, max_length=16)
    done: bool = False
    completed: list[date] = Field(default_factory=list)
    snooze: dict[date, int] = Field(default_factory=dict)

    @field_validator("day", mode="before")
    @classmethod
    def valid_day(cls, value: object) -> date:
        """校验首次日。"""
        return _day(value)

    @field_validator("completed", mode="before")
    @classmethod
    def completed_days(cls, values: object) -> list[date]:
        """完成状态按发生日保存。"""
        if not isinstance(values, list):
            raise ValueError("invalid completed")
        return [_day(v) for v in values]

    @field_validator("snooze", mode="before")
    @classmethod
    def snoozed_days(cls, values: object) -> dict:
        """稍后提醒属于具体发生日。"""
        if not isinstance(values, dict):
            raise ValueError("invalid snooze")
        return {_day(k): v for k, v in values.items()}

    @model_validator(mode="after")
    def consistent(self) -> Self:
        """拒绝日期进位和重复规则；毫秒推迟时间来自当前任务，不接受任意外发目标。"""
        if not self.content.strip() or not 1970 <= self.day.year <= 9998:
            raise ValueError("invalid todo")
        if len(self.reminders) != len(set(self.reminders)):
            raise ValueError("duplicate reminder")
        for value in self.reminders:
            if isinstance(value, str) and not 1970 <= datetime.fromisoformat(value).year <= 9998:
                raise ValueError("invalid reminder")
        if any(not 0 < ms < 253370764800000 for ms in self.snooze.values()):
            raise ValueError("invalid snooze")
        return self


class TodoPreferences(PrivateModel):
    timezone: str = Field(min_length=1, max_length=80)
    email: bool = False
    advance: Advance | None = 0
    all_day: Clock = "09:00"

    @field_validator("timezone")
    @classmethod
    def known_zone(cls, value: str) -> str:
        """跨设备沿用账号选择的时区，不以服务器时区解释本地时刻。"""
        try:
            ZoneInfo(value)
        except (ValueError, ZoneInfoNotFoundError):
            raise ValueError("unknown timezone") from None
        return value


class TodoChange(PrivateModel):
    expected_revision: str = Field(pattern=r"^(0|[1-9]\d{0,18})$")
    items: list[CloudTodo] = Field(max_length=500)
    preferences: TodoPreferences

    @field_validator("items")
    @classmethod
    def distinct_ids(cls, items: list[CloudTodo]) -> list[CloudTodo]:
        """同账号内以稳定 ID 区分同名事项，拒绝重复行而非静默覆盖。"""
        if len(items) != len({i.id for i in items}):
            raise ValueError("duplicate todo")
        return items


class TodoDeviceChange(PrivateModel):
    action: Literal["subscribe", "disable", "test"]
    device: str = Field(pattern=r"^[0-9a-f-]{36}$")
    subscription: PushSubscriptionRequest | None = None

    @model_validator(mode="after")
    def check_subscription(self) -> Self:
        """设备绑定只接收已有表可存储的厂商端点；退订不接受订阅原文。"""
        sub = self.subscription
        if (self.action == "subscribe") != (sub is not None):
            raise ValueError("subscription mismatch")
        if sub and (len(sub.endpoint) > 512 or not push_url_allowed(sub.endpoint)):
            raise ValueError("unsupported endpoint")
        return self


class TodoDevice(BaseModel):
    device: str
    label: str
    current: bool
    enabled: bool


class TodoSnapshot(BaseModel):
    revision: str
    items: list[CloudTodo]
    preferences: TodoPreferences | None
    devices: list[TodoDevice]
    push_key: str | None
    email_available: bool
