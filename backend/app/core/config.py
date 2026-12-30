import json
import os
import warnings
from typing import List, Literal, Optional, Union
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator, model_validator

DEFAULT_INSECURE_SECRET = "dev-insecure-finflow-v2-secret-key-change-in-production"
_KNOWN_INSECURE_SECRETS = {
    DEFAULT_INSECURE_SECRET,
    "09d25e094faa6ca2556c818166b7a9563b93f7099f6f0f4caa6cf63b88e8d3e7",
    "change-me",
    "changeme",
    "secret",
    "",
}


class Settings(BaseSettings):
    PROJECT_NAME: str = "FinFlow"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: Literal["development", "test", "staging", "production"] = "development"
    SEED_DEMO_DATA: bool = False
    ALLOW_DEMO_AUTH_FALLBACK: bool = False
    ALLOW_PUBLIC_REGISTRATION: Optional[bool] = None

    SECRET_KEY: str = DEFAULT_INSECURE_SECRET
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    ACCESS_COOKIE_NAME: str = "finflow_access"
    REFRESH_COOKIE_NAME: str = "finflow_refresh"
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"
    COOKIE_SECURE: Optional[bool] = None
    ALGORITHM: str = "HS256"

    # Database
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "sqlite+aiosqlite:///./finflow.db"
    )

    # Observability / Alerting
    ALERT_WEBHOOK_URL: Optional[str] = None

    # CORS
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "http://127.0.0.1:5173",
    ]

    @field_validator("ENVIRONMENT", mode="before")
    @classmethod
    def normalize_environment(cls, v):
        if isinstance(v, str):
            return v.strip().lower()
        return v

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            stripped = v.strip()
            if stripped.startswith("["):
                origins = json.loads(stripped)
            else:
                origins = [item.strip() for item in stripped.split(",") if item.strip()]
        elif isinstance(v, list):
            origins = [str(item).strip() for item in v if str(item).strip()]
        else:
            raise ValueError("BACKEND_CORS_ORIGINS must be a list or comma-separated string.")
        return origins

    @model_validator(mode="after")
    def validate_production_security(self) -> "Settings":
        if self.ALLOW_PUBLIC_REGISTRATION is None:
            self.ALLOW_PUBLIC_REGISTRATION = self.ENVIRONMENT != "production"

        has_wildcard = any(origin == "*" for origin in self.BACKEND_CORS_ORIGINS)
        if self.ENVIRONMENT == "production":
            if has_wildcard:
                raise ValueError(
                    "Wildcard '*' in BACKEND_CORS_ORIGINS is not allowed in production when credentials are enabled."
                )
            key = (self.SECRET_KEY or "").strip()
            if key in _KNOWN_INSECURE_SECRETS or len(key) < 32:
                raise ValueError("SECRET_KEY must be set to a secure random value (>=32 chars) in production.")
            if self.ALLOW_DEMO_AUTH_FALLBACK:
                raise ValueError("ALLOW_DEMO_AUTH_FALLBACK must be False in production.")
        elif has_wildcard:
            warnings.warn(
                "Wildcard '*' stripped from BACKEND_CORS_ORIGINS in non-production environment.",
                UserWarning,
                stacklevel=2,
            )
            self.BACKEND_CORS_ORIGINS = [
                origin for origin in self.BACKEND_CORS_ORIGINS if origin != "*"
            ]
        return self

    model_config = SettingsConfigDict(
        case_sensitive=True,
        env_file=".env",
        extra="ignore",
    )


settings = Settings()
