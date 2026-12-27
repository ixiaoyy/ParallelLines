"""分享、复制与投稿的最小数据合同。不得包含本机实例或可执行代码。"""

from typing import Annotated, Literal

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    field_validator,
)


class _StrictTemplate(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)

    version: StrictInt

    @field_validator("version")
    @classmethod
    def only_current_version(cls, version: int) -> int:
        """布尔值和旧格式不能作为 v1 模板载入。"""
        if version != 1:
            raise ValueError("unknown_template_version")
        return version


class SplitTemplate(_StrictTemplate):
    """仅保存控件可见性，不含姓名、预算数字、支出及实例标题。"""

    kind: Literal["split"]
    byDay: StrictBool
    budget: StrictBool
    chart: StrictBool


class WordsTemplate(_StrictTemplate):
    """只保留练习方式，不接收词表、答案和练习记录。"""

    kind: Literal["words"]
    seconds: StrictInt = Field(ge=0, le=3600)
    shuffle: StrictBool
    reverse: StrictBool
    roundSize: StrictInt = Field(ge=1, le=100)

    @field_validator("seconds")
    @classmethod
    def valid_timer(cls, value: int) -> int:
        if 0 < value < 5:
            raise ValueError("invalid_timer")
        return value


MiniTemplate = Annotated[SplitTemplate | WordsTemplate, Field(discriminator="kind")]
ShareCode = Annotated[str, Field(pattern=r"^[0-9a-f]{32}$")]
ShareRequestId = Annotated[
    str, Field(pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$")
]
Publication = Literal["unlisted", "pending", "approved", "rejected"]
ShareAction = Literal["submit", "approve", "reject", "revoke"]


class CreateMiniShare(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: ShareRequestId
    template: MiniTemplate


class ReadMiniShare(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: ShareCode


class ChangeMiniShare(ReadMiniShare):
    action: ShareAction


class SharedTemplate(BaseModel):
    """接收者只得到模板；目录或分享记录的身份、审核详情不并入副本。"""

    template: MiniTemplate


class GalleryItem(SharedTemplate):
    code: ShareCode


class ManagedShare(GalleryItem):
    state: Publication
    created_at: AwareDatetime
    revoked_at: AwareDatetime | None


class GalleryPage(BaseModel):
    items: list[GalleryItem] = Field(max_length=30)
    next_before_id: str | None


class ManagedPage(BaseModel):
    items: list[ManagedShare] = Field(max_length=30)
    next_before_id: str | None
    can_review: bool
