"""共享许愿树的请求与公开响应；响应不承载访客凭据或原始存储引用。"""

from datetime import date
from typing import Annotated, Literal, Self

from pydantic import UUID4, BaseModel, ConfigDict, Field, StringConstraints, model_validator

MAX_WISH_ITEMS = 120
MAX_WISH_PHOTOS = 12
MAX_WISH_TEXT = 200
MAX_WISH_PHOTO_BYTES = 5 * 1024 * 1024

WishKind = Literal["star", "card", "letter", "photo"]
WishOrnament = Literal["star", "bell", "ball"]
BranchXz = Annotated[float, Field(ge=-12, le=12, allow_inf_nan=False)]
BranchY = Annotated[float, Field(ge=-10, le=10, allow_inf_nan=False)]
BranchPlace = tuple[BranchXz, BranchY, BranchXz]
WishItemId = Annotated[str, StringConstraints(pattern=r"^[1-9][0-9]{0,18}$")]
WishText = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=MAX_WISH_TEXT,
    ),
]


class WishTreeCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class WishTreeMine(BaseModel):
    title: str
    share_id: str


class WishTreeParticipation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    accepting: bool


class WishItemCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: UUID4
    kind: WishKind
    place: BranchPlace
    ornament: WishOrnament | None = None
    text: WishText | None = None
    opens_on: date | None = None
    target_id: WishItemId | None = None

    @model_validator(mode="after")
    def validate_item_shape(self) -> Self:
        """按挂件类型限制属性；是否到期和目标归属由服务层核对。"""
        if (self.kind == "star") != (self.ornament is not None):
            raise ValueError("ornament_required_only_for_star")
        if (self.kind in {"card", "letter"}) != (self.text is not None):
            raise ValueError("text_required_only_for_card_or_letter")
        if (self.kind == "letter") != (self.opens_on is not None):
            raise ValueError("open_date_required_only_for_letter")
        if self.target_id is not None and self.kind != "card":
            raise ValueError("target_allowed_only_for_card")
        return self


class WishItemPublic(BaseModel):
    id: str
    kind: WishKind
    place: BranchPlace
    created_on: date
    opens_on: date | None = Field(default=None, exclude_if=lambda value: value is None)
    ornament: WishOrnament | None = Field(default=None, exclude_if=lambda value: value is None)
    # ApiResponse 自己序列化嵌套模型；在业务字段定义上明确去掉无正文的情况。
    text: str | None = Field(default=None, exclude_if=lambda value: value is None)
    sealed: bool = False
    has_photo: bool = False
    target_id: str | None = Field(default=None, exclude_if=lambda value: value is None)
    can_remove: bool = False
    received_light: bool = False
    sent_light: bool = False


class WishTreePublic(BaseModel):
    title: str
    accepting: bool
    can_manage: bool
    items: list[WishItemPublic]
