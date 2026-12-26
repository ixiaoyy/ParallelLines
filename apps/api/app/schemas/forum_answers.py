"""跨帖问答：浏览器提交问题、筛选条件和已选取的来源编号，不能提交帖子正文或链接。"""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from pydantic_core import PydanticCustomError

from app.schemas.ai import ForumConfirmation

SOURCE_LIMIT = 6
PostId = Annotated[str, StringConstraints(pattern=r"^[1-9][0-9]{0,18}$")]


class ForumQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=120)
    board: str | None = Field(default=None, min_length=1, max_length=96)
    tag: str | None = Field(default=None, min_length=1, max_length=64)
    author: str | None = Field(default=None, min_length=1, max_length=32)


class ForumSource(BaseModel):
    topic_id: str
    slug: str
    title: str
    post_id: str
    floor: int
    accepted: bool
    excerpt: str


class ForumEvidence(BaseModel):
    reader_id: str
    revision: str
    model: str | None = None
    sources: list[ForumSource]


class ForumSelection(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    query: ForumQuestion
    post_ids: list[PostId] = Field(min_length=1, max_length=SOURCE_LIMIT)

    @field_validator("post_ids")
    @classmethod
    def distinct(cls, ids: list[str]) -> list[str]:
        """维持预览顺序；同一楼层不能重复占用多个来源编号。"""
        if len(ids) != len(set(ids)) or any(int(post_id) > 2**63 - 1 for post_id in ids):
            raise PydanticCustomError("invalid_sources", "Invalid post references")
        return ids


class ForumAsk(ForumConfirmation):
    selection: ForumSelection


class ForumCitation(BaseModel):
    post_id: str
    quote: str


class ForumClaim(BaseModel):
    kind: Literal["accepted", "opinion", "disputed"]
    text: str
    citations: list[ForumCitation]


class ForumAnswer(BaseModel):
    revision: str
    claims: list[ForumClaim]
