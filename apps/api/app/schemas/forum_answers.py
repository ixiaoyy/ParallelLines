"""跨帖问答：浏览器提交问题、筛选条件和已选取的来源编号，不能提交帖子正文或链接。"""

from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)
from pydantic_core import PydanticCustomError

from app.schemas.ai import ForumConfirmation

SOURCE_LIMIT = 6
GAME_LIMIT = 3
PostId = Annotated[str, StringConstraints(pattern=r"^[1-9][0-9]{0,18}$")]


class ForumQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=120)
    board: str | None = Field(default=None, min_length=1, max_length=96)
    tag: str | None = Field(default=None, min_length=1, max_length=64)
    author: str | None = Field(default=None, min_length=1, max_length=32)
    games: bool = False


class ForumGame(BaseModel):
    """只读目录投影，不包含读者个人评分、作者资料、封面或 AI 评测。"""

    id: str
    name: str
    category: str
    description: str | None
    url: str
    kind: Literal["internal", "external"]
    rating_count: int = 0
    average_score: float | None = None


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
    games: list[ForumGame] = Field(default_factory=list)


class ForumSelection(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    query: ForumQuestion
    post_ids: list[PostId] = Field(max_length=SOURCE_LIMIT)
    game_ids: list[PostId] = Field(default_factory=list, max_length=GAME_LIMIT)

    @field_validator("post_ids", "game_ids")
    @classmethod
    def distinct(cls, ids: list[str]) -> list[str]:
        """维持预览顺序；同一楼层不能重复占用多个来源编号。"""
        if len(ids) != len(set(ids)) or any(int(post_id) > 2**63 - 1 for post_id in ids):
            raise PydanticCustomError("invalid_sources", "Invalid post references")
        return ids

    @model_validator(mode="after")
    def check_scope(self) -> "ForumSelection":
        """无讨论时仍要在打开游戏前验目录；普通跨帖核验照旧必须有楼层。"""
        if self.query.games != bool(self.game_ids) or not (self.post_ids or self.game_ids):
            raise PydanticCustomError("invalid_sources", "Invalid post references")
        return self


class ForumAsk(ForumConfirmation):
    selection: ForumSelection


class ForumCitation(BaseModel):
    post_id: str
    quote: str


class ForumClaim(BaseModel):
    kind: Literal["accepted", "opinion", "disputed"]
    text: str
    citations: list[ForumCitation]
    game_id: str | None = None


class ForumAnswer(BaseModel):
    revision: str
    claims: list[ForumClaim]
