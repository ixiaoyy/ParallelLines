"""匿名提交、管理员收件箱和并发处理合同。"""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import UUID4, BaseModel, ConfigDict, EmailStr, Field

from app.schemas.common import ORMModel

FeedbackKind = Literal["bug", "suggestion", "other"]
FeedbackStatus = Literal["pending", "processing", "resolved"]
# 只接受固定入口，不允许 URL、用户标识、搜索词、房间号或访问码进入来源字段。
FeedbackPage = Literal[
    "desk", "games", "circle", "tools", "chat", "tavern", "api", "dongjing",
    "life", "wish", "account", "main",
]
FeedbackId = Annotated[str, Field(pattern=r"^[1-9][0-9]{0,17}$")]


class FeedbackCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    submission_id: UUID4
    kind: FeedbackKind
    content: str = Field(min_length=1, max_length=2000)
    email: EmailStr | None = Field(default=None, max_length=254)
    page: FeedbackPage | None = None


class FeedbackUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    status: FeedbackStatus
    note: str = Field(max_length=2000)
    version: int = Field(strict=True, ge=1, le=2147483646)


class FeedbackItem(ORMModel):
    id: str
    kind: FeedbackKind
    content: str
    email: str | None
    page: FeedbackPage | None
    has_image: bool
    status: FeedbackStatus
    note: str
    handler_id: str | None
    version: int
    created_at: datetime
    updated_at: datetime


class FeedbackInbox(BaseModel):
    items: list[FeedbackItem]
    next_cursor: str | None
