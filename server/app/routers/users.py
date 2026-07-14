from fastapi import APIRouter, Depends, Query

from ..core.database import get_db
from ..schemas.user import PublicUser
from ..services import user_service
from ..utils.deps import get_current_user

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/search", response_model=list[PublicUser])
async def search_users(
    q: str = Query(..., min_length=1, max_length=40),
    current=Depends(get_current_user),
):
    return await user_service.search_users(get_db(), q, current["_id"])
