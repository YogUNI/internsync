from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration loaded from environment / .env (docs/02 §6)."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Supabase
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_jwks_url: str = ""
    supabase_jwt_secret: str = ""
    database_url: str = ""

    # LLM
    llm_provider: str = ""
    llm_base_url: str = "https://api.openai.com/v1"
    llm_api_key: str = ""
    llm_api_keys: str = ""
    llm_model_extract: str = ""
    llm_model_dialog: str = ""
    llm_daily_budget_usd: float = 2.0

    # Optional local ONNX models (fail-safe when unset or onnxruntime not installed)
    ner_model_path: str = ""
    assistant_model_path: str = ""

    # Optional Google Custom Search JSON API for Eksplor Magang live discovery (ADR 0016 / G2.2)
    google_cse_api_key: str = ""
    google_cse_cx: str = ""
    google_cse_cache_ttl_hours: int = 8

    # Email
    email_api_key: str = ""
    email_from: str = ""
    email_provider: str = "resend"  # "resend" (default) or "fake" for local E2E
    email_unsubscribe_secret: str = ""

    # Operations
    cron_shared_secret: str = ""
    guest_ticket_secret: str = ""
    web_app_url: str = "http://localhost:3000"
    api_public_url: str = "http://localhost:8000"
    sentry_dsn: str = ""
    allowed_origins: str = "http://localhost:3000"
    rate_limit_storage_uri: str = ""
    trusted_proxy_header: str = ""
    llm_hourly_limit: int = 30
    enable_openapi_docs: bool = False

    @property
    def llm_api_keys_list(self) -> list[str]:
        keys: list[str] = []
        for raw in self.llm_api_keys.replace("\n", ",").split(","):
            cleaned = raw.strip()
            if cleaned and cleaned not in keys:
                keys.append(cleaned)
        primary = self.llm_api_key.strip()
        if primary and primary not in keys:
            keys.append(primary)
        return keys

    @property
    def allowed_origins_list(self) -> list[str]:
        origins: list[str] = []
        for raw in self.allowed_origins.split(","):
            origin = raw.strip().rstrip("/")
            if not origin:
                continue
            if origin == "*":
                raise ValueError(
                    "ALLOWED_ORIGINS cannot contain wildcard '*' when credentials are enabled"
                )
            origins.append(origin)
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()
