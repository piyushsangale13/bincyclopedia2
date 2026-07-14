"""User document shape and serialization helpers.

MongoDB is schemaless, so 'models' here own the document structure and the
conversion between raw Mongo documents and API-facing dicts.
"""
from datetime import datetime, timezone

from ..core.security import hash_password
from ..utils.avatar import color_for


def build_user_doc(email: str, username: str, password: str) -> dict:
    return {
        "email": email.lower(),
        "username": username,
        "password_hash": hash_password(password),
        "avatar_color": color_for(username),
        "created_at": datetime.now(timezone.utc),
    }


def serialize_user(doc: dict, include_email: bool = True) -> dict:
    out = {
        "id": str(doc["_id"]),
        "username": doc["username"],
        "avatar_color": doc.get("avatar_color", "#6366f1"),
    }
    out["email"] = doc.get("email") if include_email else None
    return out
