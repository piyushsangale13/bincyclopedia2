import re
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mongodb_uri: str = "mongodb://localhost:27017"
    db_name: str = "bincyclopedia"

    jwt_secret: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 10080  # 7 days

    cors_origins: str = "http://localhost:5173"

    @property
    def cors_origin_list(self) -> list[str]:
        # Exact origins only (entries without a wildcard).
        return [
            o.strip()
            for o in self.cors_origins.split(",")
            if o.strip() and "*" not in o
        ]

    @property
    def cors_origin_regex(self) -> str | None:
        """Build a single regex from wildcard entries in CORS_ORIGINS.

        `*` maps to `[A-Za-z0-9-]*` (one DNS label — letters, digits, hyphens,
        no dots), so `https://bincyclopedia*.vercel.app` matches the production
        domain and every Vercel preview/dev deploy, but not something like
        `https://bincyclopedia.attacker.vercel.app`. Returns None when there are
        no wildcard entries. re.escape turns `.`/`*` into `\\.`/`\\*`; we then
        map `\\*` to the label wildcard.
        """
        patterns = [
            re.escape(o.strip()).replace(r"\*", r"[A-Za-z0-9-]*")
            for o in self.cors_origins.split(",")
            if o.strip() and "*" in o
        ]
        return "|".join(f"(?:{p})" for p in patterns) if patterns else None


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
