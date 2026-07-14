"""Dispatch logic for inbound WebSocket events.

Kept separate from the endpoint in routes.py so the realtime behaviour can be
unit-tested without a live socket transport.
"""
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorDatabase

from ..crud import conversations as convo_crud
from ..models.conversation import serialize_conversation
from ..services import message_service
from ..utils.objectid import to_object_id
from ..utils.time import to_iso_utc
from .manager import ConnectionManager


async def _handle_message(
    db: AsyncIOMotorDatabase,
    manager: ConnectionManager,
    user_id: str,
    data: dict,
) -> None:
    conversation_id = data.get("conversationId")
    text = (data.get("text") or "").strip()
    if not conversation_id or not text:
        return

    try:
        result = await message_service.send_message(
            db,
            to_object_id(user_id),
            to_object_id(conversation_id),
            text,
            reply_to_id=data.get("replyToId"),
        )
    except Exception:
        await manager.send_to_user(
            user_id, {"type": "error", "detail": "Message could not be sent"}
        )
        return

    message = result["message"]
    convo = result["convo"]
    members = result["members"]
    client_id = data.get("clientId")

    # Fan out to every participant (including the sender's other tabs). The
    # conversation is serialized per viewer so a brand-new direct chat shows
    # the correct "other user" on each side.
    for member in members:
        member_id = str(member["_id"])
        convo_view = serialize_conversation(convo, member_id, members)
        payload = {
            "type": "message",
            "message": message,
            "conversation": convo_view,
        }
        # Echo the sender's clientId back so their optimistic message can be
        # reconciled with the stored one (instead of appearing twice).
        if member_id == user_id and client_id:
            payload["clientId"] = client_id
        await manager.send_to_user(member_id, payload)


async def _handle_typing(
    db: AsyncIOMotorDatabase,
    manager: ConnectionManager,
    user_id: str,
    data: dict,
) -> None:
    conversation_id = data.get("conversationId")
    if not conversation_id:
        return
    convo = await convo_crud.get_by_id(db, to_object_id(conversation_id))
    if not convo or not convo_crud.is_participant(convo, to_object_id(user_id)):
        return

    payload = {
        "type": "typing",
        "conversationId": conversation_id,
        "from": user_id,
        "isTyping": bool(data.get("isTyping")),
    }
    for pid in convo.get("participants", []):
        target = str(pid)
        if target != user_id:
            await manager.send_to_user(target, payload)


async def _handle_receipt(
    db: AsyncIOMotorDatabase,
    manager: ConnectionManager,
    user_id: str,
    data: dict,
    mark_read: bool,
) -> None:
    conversation_id = data.get("conversationId")
    if not conversation_id:
        return
    convo = await convo_crud.get_by_id(db, to_object_id(conversation_id))
    if not convo or not convo_crud.is_participant(convo, to_object_id(user_id)):
        return

    now = datetime.now(timezone.utc)
    updated = await convo_crud.update_read_state(
        db, convo["_id"], user_id, now, mark_read
    )
    if not updated:
        return

    cur = updated["read_state"][user_id]
    payload = {
        "type": "receipt",
        "conversationId": conversation_id,
        "userId": user_id,
        "delivered_at": to_iso_utc(cur.get("delivered_at")),
        "read_at": to_iso_utc(cur.get("read_at")),
    }
    # Notify every participant so senders can update their tick state.
    for pid in convo.get("participants", []):
        await manager.send_to_user(str(pid), payload)


async def _handle_like(
    db: AsyncIOMotorDatabase,
    manager: ConnectionManager,
    user_id: str,
    data: dict,
) -> None:
    message_id = data.get("messageId")
    if not message_id:
        return
    result = await message_service.toggle_like(
        db, to_object_id(user_id), message_id
    )
    if not result:
        return
    convo = result["conversation"]
    payload = {
        "type": "reaction",
        "conversationId": str(convo["_id"]),
        "messageId": result["message_id"],
        "likes": result["likes"],
    }
    for pid in convo.get("participants", []):
        await manager.send_to_user(str(pid), payload)


async def handle_event(
    db: AsyncIOMotorDatabase,
    manager: ConnectionManager,
    user_id: str,
    data: dict,
) -> None:
    msg_type = data.get("type")
    if msg_type == "message":
        await _handle_message(db, manager, user_id, data)
    elif msg_type == "typing":
        await _handle_typing(db, manager, user_id, data)
    elif msg_type == "delivered":
        await _handle_receipt(db, manager, user_id, data, mark_read=False)
    elif msg_type == "read":
        await _handle_receipt(db, manager, user_id, data, mark_read=True)
    elif msg_type == "like":
        await _handle_like(db, manager, user_id, data)
