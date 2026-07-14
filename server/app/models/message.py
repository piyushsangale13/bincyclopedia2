from datetime import datetime, timezone

from bson import ObjectId

from ..utils.time import to_iso_utc


def build_message_doc(
    conversation_id: ObjectId,
    sender_id: ObjectId,
    text: str,
    reply_to: dict | None = None,
) -> dict:
    return {
        "conversation_id": conversation_id,
        "sender_id": sender_id,
        "text": text,
        # Snapshot of the replied-to message: {id, sender_id, text}, or None.
        "reply_to": reply_to,
        # User ids who liked this message.
        "likes": [],
        "created_at": datetime.now(timezone.utc),
    }


def serialize_message(doc: dict) -> dict:
    # created_at is emitted as an explicit-UTC ISO string: directly
    # JSON-serializable for websocket.send_json (Starlette uses plain
    # json.dumps, which can't encode datetime) and always carrying the
    # "+00:00" offset so the client converts it to local time. Pydantic
    # response models accept the ISO string on the REST side too.
    return {
        "id": str(doc["_id"]),
        "conversation_id": str(doc["conversation_id"]),
        "sender_id": str(doc["sender_id"]),
        "text": doc["text"],
        "reply_to": doc.get("reply_to"),
        "likes": [str(u) for u in doc.get("likes", [])],
        "created_at": to_iso_utc(doc["created_at"]),
    }
