from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from .user import PublicUser


class CreateDirectRequest(BaseModel):
    user_id: str


class CreateGroupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    member_ids: list[str] = Field(min_length=1, max_length=100)


class ReadCursor(BaseModel):
    delivered_at: datetime | None = None
    read_at: datetime | None = None


class ConversationOut(BaseModel):
    id: str
    type: Literal["direct", "group"]
    name: str | None = None
    avatar_color: str | None = None
    other_user: PublicUser | None = None
    members: list[PublicUser] = []
    last_message: str | None = None
    last_message_at: datetime | None = None
    read_state: dict[str, ReadCursor] = {}
    unread_count: int = 0
