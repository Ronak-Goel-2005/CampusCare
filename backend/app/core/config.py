import logging
import secrets
from pathlib import Path
from typing import Any, List
from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


logger = logging.getLogger(__name__)


class Settings(BaseSettings):
    app_name: str = "CampusCare API"
    environment: str = Field(
        default="development",
        validation_alias=AliasChoices("APP_ENV", "ENVIRONMENT"),
    )
    api_v1_prefix: str = "/api/v1"

    # Hosted PostgreSQL or MySQL, with a local SQLite fallback for development.
    database_url: str = ""
    database_pool_size: int = Field(default=5, ge=1)
    database_max_overflow: int = Field(default=10, ge=0)

    # JWT & signed URL security
    jwt_secret_key: str = ""
    signed_url_secret: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 120

    # Private document storage (outside any public static directory)
    upload_dir: str = "./storage/private"
    max_upload_size_bytes: int = 5 * 1024 * 1024  # 5 MB

    # CORS
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Institution-configured contact shown on urgent help paths
    urgent_help_contact_text: str = "Student Welfare Desk · Room 104, Admin Block · welfare-desk@example.edu"

    # Optional Google Gemini API (backend-only)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    gemini_embed_model: str = "text-embedding-004"

    sample_data_password: str = Field(
        default="", validation_alias=AliasChoices("SAMPLE_DATA_PASSWORD", "DEMO_SEED_PASSWORD")
    )
    auto_seed_dev: bool = True

    model_config = SettingsConfigDict(env_file=".env", extra="ignore", populate_by_name=True)

    def model_post_init(self, __context: Any) -> None:
        if self.environment.lower() != "development":
            return

        generated = []
        if not self.jwt_secret_key:
            self.jwt_secret_key = secrets.token_urlsafe(48)
            generated.append("JWT_SECRET_KEY")
        if not self.signed_url_secret:
            self.signed_url_secret = secrets.token_urlsafe(48)
            generated.append("SIGNED_URL_SECRET")
        if generated:
            logger.warning(
                "Missing %s in development; generated random per-process secret(s). "
                "Configure them to keep tokens valid across restarts.",
                " and ".join(generated),
            )

    def validate_security_secrets(self) -> None:
        if self.environment.lower() == "development":
            return
        missing = []
        if not self.jwt_secret_key:
            missing.append("JWT_SECRET_KEY")
        if not self.signed_url_secret:
            missing.append("SIGNED_URL_SECRET")
        if missing:
            raise RuntimeError(
                "Required security environment variable(s) missing: " + ", ".join(missing)
            )

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def upload_path(self) -> Path:
        path = Path(self.upload_dir)
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def db_mode(self) -> str:
        url = self.effective_database_url
        if url.startswith("postgresql"):
            return "postgresql"
        if url.startswith("mysql"):
            return "mysql"
        if self.database_url.strip().startswith("sqlite"):
            return "sqlite"
        return "sqlite_dev_fallback"

    @property
    def effective_database_url(self) -> str:
        url = self.database_url.strip()
        scheme, separator, address = url.partition("://")
        if separator and scheme in {"postgres", "postgresql"}:
            return "postgresql+psycopg://" + address
        return url or "sqlite:///./campuscare_dev.db"


settings = Settings()
