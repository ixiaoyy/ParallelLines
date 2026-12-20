"""阿废模拟对话的请求与可追溯依据，不含用户身份字段。"""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, StringConstraints

AfeiChatTopic = Literal[
    "diary", "today", "yesterday", "cat", "job", "wallet", "personal", "book", "privacy", "casual"
]


class AfeiChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
    previous_topic: AfeiChatTopic | None = None


class AfeiModelPreviewRequest(AfeiChatRequest):
    """请求号由调用方生成，同账号重发时必须保留原号码与内容。"""

    request_id: UUID


class AfeiChatSource(BaseModel):
    kind: Literal["world", "event", "participation"]
    description: str
    occurred_at: datetime
    record_id: int | None = None


class AfeiChatReply(BaseModel):
    mode: Literal["simulation"]
    persona_version: str
    topic: AfeiChatTopic
    text: str
    source: AfeiChatSource | None


class AfeiModelPreviewReply(BaseModel):
    mode: Literal["model_preview"]
    request_id: str
    persona_version: str
    topic: AfeiChatTopic
    world_version: int
    text: str
    source: AfeiChatSource | None
    replayed: bool = False


class AfeiRoomReply(BaseModel):
    """区分实模、默认模拟和异常时的模拟。"""

    mode: Literal["luna", "simulation", "fallback"]
    persona_version: str
    topic: AfeiChatTopic
    text: str
    source: AfeiChatSource | None
