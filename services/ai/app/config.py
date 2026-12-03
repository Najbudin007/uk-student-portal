"""Service settings, read from the environment (see .env.example)."""

from functools import lru_cache
from typing import Literal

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
    dependency_timeout_seconds: float = 2.0

    # Evaluator. Decision 2026-12-02: Claude Opus 5.5; decision 2026-12-03: OpenAI selectable too (docs/spec/14 §1).
    # The provider, model and prompt version are stored with every evaluation, so reports stay auditable (rule 9).
    llm_provider: Literal["anthropic", "openai"] = "anthropic"
    anthropic_api_key: SecretStr | None = None
    interview_model: str = "claude-opus-5-5"
    openai_api_key: SecretStr | None = None
    openai_model: str = "gpt-5.5"
    # Reasoning effort for both providers: low | medium | high.
    evaluation_effort: str = "high"
    follow_up_effort: str = "low"
    llm_timeout_seconds: float = 120.0
    answer_concurrency: int = 4

    @property
    def evaluator_model(self) -> str:
        """The model id in use, as stored on evaluations and usage rows."""
        return self.openai_model if self.llm_provider == "openai" else self.interview_model

    @property
    def llm_configured(self) -> bool:
        key = self.openai_api_key if self.llm_provider == "openai" else self.anthropic_api_key
        return bool(key and key.get_secret_value())

    # Transcription (decision 2026-12-02: Deepgram Nova-3). Word-level confidence drives "needs review".
    deepgram_api_key: SecretStr | None = None
    deepgram_model: str = "nova-3"
    deepgram_url: str = "https://api.deepgram.com/v1/listen"
    transcription_timeout_seconds: float = 90.0
    # Below this mean word confidence an answer is flagged: the transcript may be wrong, so it goes to staff review
    # and never lowers English communication (docs/spec/12 §8.5.5). Calibrate with the M-5 accuracy test.
    low_transcript_confidence: float = 0.80
    # Extract a mono 16 kHz audio track with ffmpeg before upload when ffmpeg is installed (smaller, faster).
    extract_audio: bool = True
    max_download_bytes: int = 62_914_560


@lru_cache
def get_settings() -> Settings:
    return Settings()
