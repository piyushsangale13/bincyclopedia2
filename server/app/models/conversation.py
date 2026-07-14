from datetime import datetime, timezone

from bson import ObjectId

from ..utils.avatar import color_for
from ..utils.time import to_iso_utc


def build_direct_conversation_doc(user_a: ObjectId, user_b: ObjectId) -> dict:
    # Sort participant ids so the pair is order-independent and unique.
    participants = sorted([user_a, user_b], key=str)
    return {
        "type": "direct",
        "participants": participants,
        "name": None,
        "avatar_color": None,
        "created_by": None,
        "last_message": None,
        "last_message_at": None,
        # Per-user read receipts: { "<user id>": {"delivered_at", "read_at"} }
        "read_state": {},
        "created_at": datetime.now(timezone.utc),
    }


def build_group_conversation_doc(
    name: str, creator_id: ObjectId, member_ids: list[ObjectId]
) -> dict:
    # The creator is always a participant.
    participants = list({creator_id, *member_ids})
    return {
        "type": "group",
        "participants": participants,
        "name": name.strip(),
        "avatar_color": color_for(name.strip() or "group"),
        "created_by": creator_id,
        "last_message": None,
        "last_message_at": None,
        "read_state": {},
        "created_at": datetime.now(timezone.utc),
    }


def serialize_read_state(read_state: dict) -> dict:
    """Convert stored per-user read cursors to ISO strings for the client."""
    out = {}
    for user_id, cur in (read_state or {}).items():
        out[user_id] = {
            "delivered_at": to_iso_utc(cur.get("delivered_at")),
            "read_at": to_iso_utc(cur.get("read_at")),
        }
    return out


def serialize_conversation(
    convo: dict, viewer_id: str, members: list[dict], unread_count: int = 0
) -> dict:
    """Serialize a conversation from a specific viewer's perspective.

    `members` is the list of raw user docs for every participant. For direct
    chats the viewer sees the *other* person; for groups they see the name.
    """
    from .user import serialize_user

    member_users = [serialize_user(m, include_email=False) for m in members]
    convo_type = convo.get("type", "direct")

    out = {
        "id": str(convo["_id"]),
        "type": convo_type,
        "name": convo.get("name"),
        "avatar_color": convo.get("avatar_color"),
        "members": member_users,
        "other_user": None,
        "last_message": convo.get("last_message"),
        "last_message_at": to_iso_utc(convo.get("last_message_at")),
        "read_state": serialize_read_state(convo.get("read_state", {})),
        "unread_count": unread_count,
    }

    if convo_type == "direct":
        other = next((m for m in member_users if m["id"] != viewer_id), None)
        out["other_user"] = other
        if other and not out["avatar_color"]:
            out["avatar_color"] = other["avatar_color"]

    return out
