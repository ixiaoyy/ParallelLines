"""栏目对外展示数据与后台权限字段分离。"""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    TypeAdapter,
    field_validator,
    model_validator,
)

from app.schemas.common import ORMModel

Key = Annotated[str, Field(pattern=r"^[1-9][0-9]{0,17}$")]
Rating = Annotated[int, Field(strict=True, ge=1, le=5)]
Number = Annotated[int, Field(ge=1, le=2147483647)]


def checked_url(value: str) -> str:
    """只校验可点击的公开 HTTP(S) 地址，服务端不会代为抓取。"""
    if not value:
        return ""
    url = TypeAdapter(HttpUrl).validate_python(value)
    if url.username or url.password or len(str(url)) > 2048:
        raise ValueError("请提供不含账号信息的链接")
    return str(url)


class DjDraft(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    issue: Number
    position: Number
    kind: Literal["reply", "news"]
    title: str = Field(min_length=1, max_length=120)
    context: str = Field(max_length=1200)
    answer: str = Field(max_length=1200)
    prompt: str = Field(max_length=60)
    cut: int = Field(ge=0, le=100)
    source: str = Field(min_length=1, max_length=2048)
    attribution: str = Field(min_length=1, max_length=160)
    permission: str = Field(max_length=500)
    redacted: bool
    submission_id: Key | None = None
    version: datetime | None = None

    _url = field_validator("source")(checked_url)

    @model_validator(mode="after")
    def check_reveal(self):
        """0 直出；1–99 指定原图遮挡起点；100 只揭晓后续文字。"""
        if self.cut and not self.prompt:
            raise ValueError("请填写揭晓按钮文案")
        if self.cut == 100 and not self.answer:
            raise ValueError("请填写要揭晓的后续")
        return self


class DjItem(ORMModel):
    id: str
    issue: int
    position: int
    kind: str
    title: str
    context: str
    answer: str
    prompt: str
    cut: int
    source: str
    attribution: str
    updated_at: datetime


class DjReaction(BaseModel):
    item_id: Key
    action: Literal["reveal", "score", "favorite"]
    score: Rating | None = None
    favorite: bool | None = None

    @model_validator(mode="after")
    def check_action(self):
        """明确区分取消收藏和缺失，不能把未打分折为零。"""
        if (self.score is not None) != (self.action == "score") or (self.favorite is not None) != (
            self.action == "favorite"
        ):
            raise ValueError("操作和参数不匹配")
        return self


class DjState(BaseModel):
    revealed: bool = False
    favorite: bool = False
    score: int | None = None
    counts: list[int] | None = None


class DjIssue(BaseModel):
    issue: int
    total: int
    revealed: int
    rated: int
    average: float | None


class DjFeed(BaseModel):
    account_id: str | None
    issues: list[DjIssue]
    issue: int | None
    items: list[DjItem]
    reactions: dict[str, DjState]
    badges: dict[str, int]
    trails: dict[str, list[dict[str, str | int]]]
    wearing: str
    guest_retired: bool
    claim: dict[str, int] | None


class DjChoice(BaseModel):
    action: Literal["wear", "remove", "reject"]
    badge: str = Field(min_length=1, max_length=24)


class DjLink(BaseModel):
    id: str
    issue: int
    title: str


class DjSubmission(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    source: str = Field(default="", max_length=2048)
    note: str = Field(default="", max_length=1000)
    _url = field_validator("source")(checked_url)


class DjReport(BaseModel):
    item_id: Key
    reason: str = Field(min_length=1, max_length=500, pattern=r"\S")


class DjMail(ORMModel):
    id: str
    item_id: str | None
    kind: str
    status: str
    source: str
    note: str
    reason: str
    created_at: datetime
    has_image: bool = False


class DjReview(BaseModel):
    status: Literal["approved", "rejected", "supplement", "resolved"]
    reason: str = Field(min_length=1, max_length=500, pattern=r"\S")


class DjAdminItem(DjItem):
    status: str
    permission: str
    redacted: bool
    reads: int
    favorites: int
    votes: int


class DjManage(BaseModel):
    items: list[DjAdminItem]
    inbox: list[DjMail]


class DjPublish(BaseModel):
    status: Literal["published", "hidden"]
    version: datetime
