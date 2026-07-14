import re

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase


async def get_by_id(db: AsyncIOMotorDatabase, user_id: ObjectId) -> dict | None:
    return await db.users.find_one({"_id": user_id})


async def get_many(
    db: AsyncIOMotorDatabase, ids: list[ObjectId]
) -> list[dict]:
    """Fetch many users in a single round-trip (avoids N+1 lookups)."""
    if not ids:
        return []
    cursor = db.users.find({"_id": {"$in": ids}})
    return [doc async for doc in cursor]


async def get_by_email(db: AsyncIOMotorDatabase, email: str) -> dict | None:
    return await db.users.find_one({"email": email.lower()})


async def get_by_username(db: AsyncIOMotorDatabase, username: str) -> dict | None:
    return await db.users.find_one({"username": username})


async def insert(db: AsyncIOMotorDatabase, doc: dict) -> dict:
    result = await db.users.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc


async def search(
    db: AsyncIOMotorDatabase, query: str, exclude_id: ObjectId, limit: int = 20
) -> list[dict]:
    pattern = re.escape(query.strip().lower())
    cursor = db.users.find(
        {
            "username": {"$regex": pattern, "$options": "i"},
            "_id": {"$ne": exclude_id},
        }
    ).limit(limit)
    return [doc async for doc in cursor]
