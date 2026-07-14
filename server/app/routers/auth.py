from fastapi import APIRouter, Depends

from ..core.database import get_db
from ..models.user import serialize_user
from ..schemas.auth import AuthResponse, LoginRequest, SignupRequest
from ..schemas.user import PublicUser
from ..services import auth_service
from ..utils.deps import get_current_user

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/signup", response_model=AuthResponse)
async def signup(body: SignupRequest):
    return await auth_service.signup(get_db(), body)


@router.post("/login", response_model=AuthResponse)
async def login(body: LoginRequest):
    return await auth_service.login(get_db(), body)


@router.get("/me", response_model=PublicUser)
async def me(current=Depends(get_current_user)):
    return serialize_user(current)
