from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from .config import settings

_client: AsyncIOMotorClient | None = None
_db: AsyncIOMotorDatabase | None = None


def get_db() -> AsyncIOMotorDatabase:
    if _db is None:
        raise RuntimeError("Database not initialised. Call connect_to_mongo() first.")
    return _db


async def connect_to_mongo() -> None:
    global _client, _db
    _client = AsyncIOMotorClient(settings.mongodb_uri)
    _db = _client[settings.db_name]

    # Enforce uniqueness / query performance at the database level.
    await _db.users.create_index("email", unique=True)
    await _db.users.create_index("username", unique=True)
    await _db.messages.create_index([("conversation_id", 1), ("created_at", 1)])
    await _db.conversations.create_index("participants")


async def close_mongo_connection() -> None:
    global _client
    if _client is not None:
        _client.close()
