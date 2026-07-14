from datetime import datetime

from pydantic import BaseModel


class ReplyTo(BaseModel):
    id: str
    sender_id: str
    text: str


class MessageOut(BaseModel):
    id: str
    conversation_id: str
    sender_id: str
    text: str
    reply_to: ReplyTo | None = None
    likes: list[str] = []
    created_at: datetime
