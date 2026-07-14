import re

from pydantic import BaseModel, EmailStr, Field, field_validator

from .user import PublicUser

USERNAME_RE = re.compile(r"^[a-z0-9_]{3,20}$")


class SignupRequest(BaseModel):
    email: EmailStr
    username: str
    password: str = Field(min_length=6, max_length=128)

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        v = v.strip().lower()
        if not USERNAME_RE.match(v):
            raise ValueError(
                "Username must be 3-20 chars: lowercase letters, numbers, underscore."
            )
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class AuthResponse(BaseModel):
    token: str
    user: PublicUser
