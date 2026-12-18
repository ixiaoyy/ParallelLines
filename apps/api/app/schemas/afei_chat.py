"""阿废模拟对话的请求与可追溯依据，不含用户身份字段。"""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints

AfeiChatTopic = Literal[
    "diary", "today", "yesterday", "cat", "job", "wallet", "personal", "book", "privacy", "casual"
]


class AfeiChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
    previous_topic: AfeiChatTopic | None = None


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
