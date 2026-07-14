from fastapi import APIRouter, Depends, Query

from ..core.database import get_db
from ..schemas.conversation import (
    ConversationOut,
    CreateDirectRequest,
    CreateGroupRequest,
)
from ..schemas.message import MessageOut
from ..services import conversation_service
from ..utils.deps import get_current_user

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


@router.get("", response_model=list[ConversationOut])
async def list_conversations(current=Depends(get_current_user)):
    return await conversation_service.list_conversations(get_db(), current["_id"])


@router.post("/direct", response_model=ConversationOut)
async def create_direct(body: CreateDirectRequest, current=Depends(get_current_user)):
    return await conversation_service.create_direct(
        get_db(), current["_id"], body.user_id
    )


@router.post("/group", response_model=ConversationOut)
async def create_group(body: CreateGroupRequest, current=Depends(get_current_user)):
    return await conversation_service.create_group(
        get_db(), current["_id"], body.name, body.member_ids
    )


@router.get("/{conversation_id}/messages", response_model=list[MessageOut])
async def get_messages(
    conversation_id: str,
    before: str | None = Query(None, description="Return messages older than this message id"),
    limit: int = Query(100, ge=1, le=200),
    current=Depends(get_current_user),
):
    return await conversation_service.get_messages(
        get_db(), current["_id"], conversation_id, before=before, limit=limit
    )
