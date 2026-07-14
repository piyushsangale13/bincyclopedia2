from datetime import datetime

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase


async def count_after(
    db: AsyncIOMotorDatabase,
    conversation_id: ObjectId,
    exclude_sender: ObjectId,
    after: datetime | None,
) -> int:
    """Count messages in a conversation from other people newer than `after`
    (the viewer's read cursor). Used for the sidebar unread badge."""
    query: dict = {
        "conversation_id": conversation_id,
        "sender_id": {"$ne": exclude_sender},
    }
    if after is not None:
        query["created_at"] = {"$gt": after}
    return await db.messages.count_documents(query)


async def get_by_id(
    db: AsyncIOMotorDatabase, message_id: ObjectId
) -> dict | None:
    return await db.messages.find_one({"_id": message_id})


async def set_likes(
    db: AsyncIOMotorDatabase, message_id: ObjectId, likes: list[ObjectId]
) -> None:
    await db.messages.update_one(
        {"_id": message_id}, {"$set": {"likes": likes}}
    )


async def insert(db: AsyncIOMotorDatabase, doc: dict) -> dict:
    result = await db.messages.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc


async def list_for_conversation(
    db: AsyncIOMotorDatabase,
    conversation_id: ObjectId,
    limit: int = 100,
    before_id: ObjectId | None = None,
) -> list[dict]:
    # Keyset pagination by _id (monotonic with insertion order, so it tracks
    # created_at without datetime ties). Fetch the most recent `limit` messages
    # older than `before_id`, sorted descending, then reverse into chronological
    # order for display. `before_id=None` returns the newest page.
    query: dict = {"conversation_id": conversation_id}
    if before_id is not None:
        query["_id"] = {"$lt": before_id}

    cursor = db.messages.find(query).sort("_id", -1).limit(limit)
    docs = [doc async for doc in cursor]
    docs.reverse()
    return docs
