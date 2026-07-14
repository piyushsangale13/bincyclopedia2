from pydantic import BaseModel, EmailStr


class PublicUser(BaseModel):
    id: str
    username: str
    email: EmailStr | None = None
    avatar_color: str
