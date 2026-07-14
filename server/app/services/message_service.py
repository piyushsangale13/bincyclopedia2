from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from ..crud import conversations as convo_crud
from ..crud import messages as messages_crud
from ..crud import users as users_crud
from ..models.message import build_message_doc, serialize_message


async def _build_reply_snapshot(
    db: AsyncIOMotorDatabase, conversation_id: ObjectId, reply_to_id
) -> dict | None:
    """Snapshot the replied-to message so the quote renders without a lookup."""
    if not reply_to_id:
        return None
    try:
        original = await messages_crud.get_by_id(db, ObjectId(reply_to_id))
    except Exception:
        return None
    # Only allow replying to a message in the same conversation.
    if not original or original["conversation_id"] != conversation_id:
        return None
    snippet = original["text"]
    if len(snippet) > 140:
        snippet = snippet[:140] + "…"
    return {
        "id": str(original["_id"]),
        "sender_id": str(original["sender_id"]),
        "text": snippet,
    }


async def toggle_like(
    db: AsyncIOMotorDatabase, user_id: ObjectId, message_id: str
) -> dict | None:
    """Toggle the current user's like on a message. Returns the conversation
    doc, message id, and the updated list of liker ids (or None if invalid)."""
    try:
        msg = await messages_crud.get_by_id(db, ObjectId(message_id))
    except Exception:
        return None
    if not msg:
        return None

    convo = await convo_crud.get_by_id(db, msg["conversation_id"])
    if not convo or not convo_crud.is_participant(convo, user_id):
        return None

    likes = list(msg.get("likes") or [])
    if user_id in likes:
        likes = [u for u in likes if u != user_id]
    else:
        likes.append(user_id)
    await messages_crud.set_likes(db, msg["_id"], likes)

    return {
        "conversation": convo,
        "message_id": str(msg["_id"]),
        "likes": [str(u) for u in likes],
    }


async def send_message(
    db: AsyncIOMotorDatabase,
    sender_id: ObjectId,
    conversation_id: ObjectId,
    text: str,
    reply_to_id: str | None = None,
) -> dict:
    """Persist a message to a conversation and return everything the
    WebSocket layer needs to fan it out: the serialized message, the raw
    conversation doc, and the participants' user docs.
    """
    text = text.strip()
    if not text:
        raise ValueError("Empty message")
    if len(text) > 4000:
        text = text[:4000]

    convo = await convo_crud.get_by_id(db, conversation_id)
    if not convo:
        raise ValueError("Conversation not found")
    if not convo_crud.is_participant(convo, sender_id):
        raise ValueError("Not a participant")

    reply_to = await _build_reply_snapshot(db, convo["_id"], reply_to_id)
    doc = build_message_doc(convo["_id"], sender_id, text, reply_to=reply_to)
    doc = await messages_crud.insert(db, doc)
    await convo_crud.touch(db, convo["_id"], text, doc["created_at"])

    # Single $in query instead of one lookup per participant.
    members = await users_crud.get_many(db, convo.get("participants", []))

    return {
        "message": serialize_message(doc),
        "convo": convo,
        "members": members,
    }
