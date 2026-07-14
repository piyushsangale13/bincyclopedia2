from datetime import datetime

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from ..models.conversation import (
    build_direct_conversation_doc,
    build_group_conversation_doc,
)


async def get_or_create_direct(
    db: AsyncIOMotorDatabase, user_a: ObjectId, user_b: ObjectId
) -> dict:
    participants = sorted([user_a, user_b], key=str)
    convo = await db.conversations.find_one(
        {"type": "direct", "participants": participants}
    )
    if convo:
        return convo

    doc = build_direct_conversation_doc(user_a, user_b)
    result = await db.conversations.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc


async def create_group(
    db: AsyncIOMotorDatabase,
    name: str,
    creator_id: ObjectId,
    member_ids: list[ObjectId],
) -> dict:
    doc = build_group_conversation_doc(name, creator_id, member_ids)
    result = await db.conversations.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc


async def get_by_id(db: AsyncIOMotorDatabase, convo_id: ObjectId) -> dict | None:
    return await db.conversations.find_one({"_id": convo_id})


async def list_for_user(db: AsyncIOMotorDatabase, user_id: ObjectId) -> list[dict]:
    cursor = db.conversations.find({"participants": user_id}).sort(
        "last_message_at", -1
    )
    return [doc async for doc in cursor]


async def touch(
    db: AsyncIOMotorDatabase, convo_id: ObjectId, text: str, when: datetime
) -> None:
    await db.conversations.update_one(
        {"_id": convo_id},
        {"$set": {"last_message": text, "last_message_at": when}},
    )


def is_participant(convo: dict, user_id: ObjectId) -> bool:
    return user_id in convo.get("participants", [])


async def update_read_state(
    db: AsyncIOMotorDatabase,
    convo_id: ObjectId,
    user_id: str,
    when: datetime,
    mark_read: bool,
) -> dict | None:
    """Advance a user's delivered/read cursors (never move them backwards).

    Read-modify-write (rather than $max) so it behaves identically on real
    MongoDB and the in-memory test mock.
    """
    from ..utils.time import ensure_aware

    convo = await db.conversations.find_one({"_id": convo_id})
    if not convo:
        return None

    read_state = dict(convo.get("read_state") or {})
    cur = dict(read_state.get(user_id, {}))

    delivered = ensure_aware(cur.get("delivered_at"))
    if delivered is None or when > delivered:
        cur["delivered_at"] = when
    if mark_read:
        read = ensure_aware(cur.get("read_at"))
        if read is None or when > read:
            cur["read_at"] = when

    read_state[user_id] = cur
    await db.conversations.update_one(
        {"_id": convo_id}, {"$set": {"read_state": read_state}}
    )
    convo["read_state"] = read_state
    return convo
