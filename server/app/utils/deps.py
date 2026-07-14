from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..core.database import get_db
from ..core.security import decode_access_token
from ..crud import users as users_crud
from .objectid import to_object_id

bearer_scheme = HTTPBearer(auto_error=True)


async def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> dict:
    user_id = decode_access_token(creds.credentials)
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )
    user = await users_crud.get_by_id(get_db(), to_object_id(user_id))
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user
