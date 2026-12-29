"""公开网页快照，仅含纯文本与可核对的单元格，绝不向客户端透传网页代码。"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class WebRead(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    url: str = Field(min_length=1, max_length=4096)


class TextBlock(BaseModel):
    type: Literal["heading", "paragraph"]
    text: str


class WebTable(BaseModel):
    type: Literal["table"] = "table"
    rows: list[list[str]]
    header_rows: int
    merged: bool


class WebList(BaseModel):
    type: Literal["list"] = "list"
    items: list[str]


class WebDocument(BaseModel):
    title: str
    source: str
    content_type: Literal["webpage"] = "webpage"
    blocks: list[TextBlock | WebTable | WebList]
