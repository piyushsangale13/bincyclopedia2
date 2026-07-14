import asyncio

from bson import ObjectId
from fastapi import HTTPException
from motor.motor_asyncio import AsyncIOMotorDatabase

from ..crud import conversations as convo_crud
from ..crud import messages as messages_crud
from ..crud import users as users_crud
from ..models.conversation import serialize_conversation
from ..models.message import serialize_message
from ..utils.objectid import to_object_id


async def fetch_members(db: AsyncIOMotorDatabase, convo: dict) -> list[dict]:
    # Single $in query instead of one lookup per participant.
    return await users_crud.get_many(db, convo.get("participants", []))


async def create_direct(
    db: AsyncIOMotorDatabase, viewer_id: ObjectId, other_id_str: str
) -> dict:
    other_id = to_object_id(other_id_str)
    if other_id == viewer_id:
        raise HTTPException(status_code=400, detail="Cannot chat with yourself")
    other = await users_crud.get_by_id(db, other_id)
    if not other:
        raise HTTPException(status_code=404, detail="User not found")

    convo = await convo_crud.get_or_create_direct(db, viewer_id, other_id)
    members = await fetch_members(db, convo)
    return serialize_conversation(convo, str(viewer_id), members)


async def create_group(
    db: AsyncIOMotorDatabase,
    creator_id: ObjectId,
    name: str,
    member_id_strs: list[str],
) -> dict:
    member_ids = [to_object_id(m) for m in member_id_strs]
    # Validate every requested member exists.
    for mid in member_ids:
        if not await users_crud.get_by_id(db, mid):
            raise HTTPException(status_code=404, detail="One or more members not found")

    convo = await convo_crud.create_group(db, name, creator_id, member_ids)
    members = await fetch_members(db, convo)
    return serialize_conversation(convo, str(creator_id), members)


async def list_conversations(
    db: AsyncIOMotorDatabase, viewer_id: ObjectId
) -> list[dict]:
    convos = await convo_crud.list_for_user(db, viewer_id)
    if not convos:
        return []

    # 1) Fetch every participant across all conversations in ONE query.
    all_ids = {pid for c in convos for pid in c.get("participants", [])}
    users = await users_crud.get_many(db, list(all_ids))
    user_map = {u["_id"]: u for u in users}

    # 2) Run all unread-count queries concurrently (one round-trip's worth).
    def read_at_of(c: dict):
        return (c.get("read_state") or {}).get(str(viewer_id), {}).get("read_at")

    counts = await asyncio.gather(
        *[
            messages_crud.count_after(db, c["_id"], viewer_id, read_at_of(c))
            for c in convos
        ]
    )

    out = []
    for convo, unread in zip(convos, counts):
        members = [
            user_map[pid]
            for pid in convo.get("participants", [])
            if pid in user_map
        ]
        out.append(
            serialize_conversation(
                convo, str(viewer_id), members, unread_count=unread
            )
        )
    return out


async def get_messages(
    db: AsyncIOMotorDatabase,
    viewer_id: ObjectId,
    convo_id_str: str,
    before: str | None = None,
    limit: int = 100,
) -> list[dict]:
    convo = await convo_crud.get_by_id(db, to_object_id(convo_id_str))
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if not convo_crud.is_participant(convo, viewer_id):
        raise HTTPException(status_code=403, detail="Not a participant")

    before_id = to_object_id(before) if before else None
    msgs = await messages_crud.list_for_conversation(
        db, convo["_id"], limit=limit, before_id=before_id
    )
    return [serialize_message(m) for m in msgs]
