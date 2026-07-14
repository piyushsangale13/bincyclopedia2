from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from ..crud import users as users_crud
from ..models.user import serialize_user


async def search_users(
    db: AsyncIOMotorDatabase, query: str, current_id: ObjectId
) -> list[dict]:
    docs = await users_crud.search(db, query, exclude_id=current_id)
    return [serialize_user(u, include_email=False) for u in docs]
