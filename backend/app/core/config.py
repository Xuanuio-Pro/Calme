"""Validated environment configuration; production must supply its own secrets."""
import json
from functools import lru_cache
from typing import Literal
from urllib.parse import urlsplit
from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", case_sensitive=True,
        extra="ignore", hide_input_in_errors=True,
    )
    DATABASE_URL: str
    APP_NAME: str = "Calmi"
    APP_VERSION: str = "0.1.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False
    SECRET_KEY: str = "dev-secret-key-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(30, ge=1)
    REFRESH_TOKEN_EXPIRE_DAYS: int = Field(7, ge=1)
    PASSWORD_RESET_EXPIRE_HOURS: int = Field(1, ge=1, le=24)
    EMAIL_VERIFY_EXPIRE_HOURS: int = Field(24, ge=1, le=72)
    AUTH_EMAIL_COOLDOWN_SECONDS: int = Field(60, ge=1)
    REQUIRE_EMAIL_VERIFICATION: bool = False
    PUBLIC_WEB_URL: str = "http://localhost:13000"
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:5173,http://localhost:13000"
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "Calmi <onboarding@resend.dev>"
    REPORT_RECIPIENT_EMAILS: str = ""
    EMAIL_ENABLED: bool = False
    AI_PROVIDER: Literal["auto", "openai", "gemini", "custom"] = "auto"
    GEMINI_API_KEY: str = Field("", repr=False)
    GEMINI_MODEL: str = "gemini-3.1-flash-lite"
    CUSTOM_AI_BASE_URL: str = ""
    CUSTOM_AI_API_KEY: str = Field("", repr=False)
    CUSTOM_AI_MODEL: str = ""
    OPENAI_API_KEY: str = Field("", repr=False)
    OPENAI_MODEL: str = "gpt-6-luna"
    # "none" keeps chat replies fast; some larger models only accept "low" or higher.
    OPENAI_REASONING_EFFORT: Literal["none", "low", "medium", "high"] = "none"
    OPENAI_REALTIME_MODEL: str = "gpt-realtime-2.1-mini"
    OPENAI_TRANSCRIBE_MODEL: str = "gpt-transcribe"
    STORAGE_DIR: str = "storage"
    MAX_UPLOAD_BYTES: int = Field(5 * 1024 * 1024, ge=1024, le=25 * 1024 * 1024)
    MAX_ATTACHMENTS: int = Field(5, ge=1, le=10)
    MAX_IMAGE_PIXELS: int = Field(16_000_000, ge=1)

    @property
    def cors_origins_list(self) -> list[str]:
        raw = self.CORS_ORIGINS.strip()
        if raw.startswith("["):
            origins = json.loads(raw)
            if not isinstance(origins, list) or not all(isinstance(x, str) for x in origins):
                raise ValueError("CORS_ORIGINS must be a list of URL strings")
        else:
            origins = raw.split(",")
        result = []
        for item in origins:
            origin = item.strip().rstrip("/")
            parts = urlsplit(origin)
            if parts.scheme not in {"http", "https"} or not parts.netloc or parts.path or parts.query or parts.fragment or parts.username:
                raise ValueError("CORS_ORIGINS must contain explicit HTTP(S) origins, not wildcards")
            if origin not in result:
                result.append(origin)
        return result

    @model_validator(mode="after")
    def validate_config(self):
        self.cors_origins_list
        web = urlsplit(self.PUBLIC_WEB_URL)
        if web.scheme not in {"http", "https"} or not web.netloc or web.query or web.fragment or web.username:
            raise ValueError("PUBLIC_WEB_URL must be an HTTP(S) URL without query/fragment")
        if self.ENVIRONMENT.lower() == "production":
            if len(self.SECRET_KEY) < 32 or self.SECRET_KEY.startswith(("dev-", "your-")):
                raise ValueError("Production requires a random SECRET_KEY of at least 32 characters")
            if web.scheme != "https":
                raise ValueError("Production PUBLIC_WEB_URL must use HTTPS")
        if self.REQUIRE_EMAIL_VERIFICATION and not self.EMAIL_ENABLED:
            raise ValueError("Enable email delivery before requiring email verification")
        if self.EMAIL_ENABLED and not self.RESEND_API_KEY:
            raise ValueError("EMAIL_ENABLED requires RESEND_API_KEY")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


class AIUnavailableError(RuntimeError):
    """The selected AI service is unavailable."""


def require_openai_configured() -> None:
    if not get_settings().OPENAI_API_KEY.strip():
        raise AIUnavailableError("OPENAI_API_KEY is not configured")
