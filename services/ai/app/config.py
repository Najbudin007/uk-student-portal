"""Service settings, read from the environment (see .env.example)."""

from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="AI_", env_file=".env", extra="ignore")

    env: str = "local"
    # Read-only role on the core schema, write access only to AI-owned tables (rule 1; docs/spec/13 §4).
    database_url: SecretStr = SecretStr("postgresql://ai_service:ai_service@localhost:5432/interviewready")
    redis_url: str = "redis://localhost:6379/1"
    # Shared secret core-api sends in `Authorization: Bearer …` on internal calls.
    internal_token: SecretStr = Field(default=SecretStr(""))
    anthropic_api_key: SecretStr | None = None
    interview_model: str = "claude-opus-5-5"
    dependency_timeout_seconds: float = 2.0


@lru_cache
def get_settings() -> Settings:
    return Settings()
