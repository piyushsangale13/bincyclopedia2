from fastapi import HTTPException
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from ..core.security import create_access_token, verify_password
from ..crud import users as users_crud
from ..models.user import build_user_doc, serialize_user
from ..schemas.auth import LoginRequest, SignupRequest


async def signup(db: AsyncIOMotorDatabase, body: SignupRequest) -> dict:
    if await users_crud.get_by_email(db, body.email):
        raise HTTPException(status_code=409, detail="Email already registered")
    if await users_crud.get_by_username(db, body.username):
        raise HTTPException(status_code=409, detail="Username already taken")

    doc = build_user_doc(body.email, body.username, body.password)
    try:
        doc = await users_crud.insert(db, doc)
    except DuplicateKeyError:
        # Guards against the race between the checks above and the insert.
        raise HTTPException(status_code=409, detail="Email or username already taken")

    token = create_access_token(str(doc["_id"]))
    return {"token": token, "user": serialize_user(doc)}


async def login(db: AsyncIOMotorDatabase, body: LoginRequest) -> dict:
    user = await users_crud.get_by_email(db, body.email)
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token(str(user["_id"]))
    return {"token": token, "user": serialize_user(user)}
