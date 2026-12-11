import json
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    DATABASE_URL: str
    JWT_SECRET: SecretStr = Field(..., min_length=32)
    JWT_ALGORITHM: Literal["HS256"] = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=30, gt=0)
    CORS_ORIGINS: str | list[str] = Field(
        default="http://localhost:5173,http://127.0.0.1:5173"
    )

    SMTP_HOST: str | None = None
    SMTP_PORT: int = Field(default=587, gt=0, le=65535)
    SMTP_USERNAME: str | None = None
    SMTP_PASSWORD: SecretStr | None = None
    SMTP_FROM_EMAIL: str | None = None
    SMTP_USE_TLS: bool = True
    MEDIA_DIRECTORY: Path = Path("media")
    MEDIA_MAX_UPLOAD_BYTES: int = Field(default=5 * 1024 * 1024, gt=0)
    MEDIA_MAX_IMAGE_PIXELS: int = Field(default=20_000_000, gt=0)

    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        """Parse configured CORS origins from comma-separated text or JSON list."""
        if isinstance(self.CORS_ORIGINS, list):
            return [
                str(origin).strip().rstrip("/")
                for origin in self.CORS_ORIGINS
                if str(origin).strip()
            ]
        raw = self.CORS_ORIGINS.strip()
        if not raw:
            return []
        if raw.startswith("["):
            parsed = json.loads(raw)
            return [
                str(origin).strip().rstrip("/")
                for origin in parsed
                if str(origin).strip()
            ]
        return [
            origin.strip().rstrip("/")
            for origin in raw.split(",")
            if origin.strip()
        ]

    @property
    def media_directory(self) -> Path:
        """Resolve relative media storage paths from the backend directory."""
        if self.MEDIA_DIRECTORY.is_absolute():
            return self.MEDIA_DIRECTORY
        return ENV_FILE.parent / self.MEDIA_DIRECTORY


settings = Settings()
