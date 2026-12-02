"""
Claude calls with structured outputs (docs: claude-api skill, Python). One async client per process.

- Output is constrained by a JSON schema (output_config.format) and then validated again with strict Pydantic models.
- Server-side refusal fallback is on (beta server-side-fallback-2026-07-01, fallbacks "default").
- The fixed system prompt is cached.
"""

import time
from dataclasses import dataclass
from typing import Any

import anthropic
from pydantic import BaseModel, ValidationError

from app.config import Settings
from app.evaluation.schema import output_json_schema


class LLMError(Exception):
    """The model call failed or returned something unusable. Retryable by the caller."""


@dataclass
class LLMResult:
    parsed: BaseModel
    model: str
    input_tokens: int
    output_tokens: int
    latency_ms: int
    request_id: str | None
    raw: str = ""


_client: anthropic.AsyncAnthropic | None = None


def client(settings: Settings) -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        key = settings.anthropic_api_key.get_secret_value() if settings.anthropic_api_key else None
        # With no key set, the SDK falls back to ANTHROPIC_API_KEY / an `ant auth login` profile.
        _client = (
            anthropic.AsyncAnthropic(api_key=key, max_retries=2, timeout=settings.llm_timeout_seconds)
            if key
            else anthropic.AsyncAnthropic(max_retries=2, timeout=settings.llm_timeout_seconds)
        )
    return _client


async def structured[T: BaseModel](
    settings: Settings,
    *,
    system: str,
    messages: list[dict[str, str]],
    schema: type[T],
    effort: str,
    max_tokens: int = 16000,
) -> LLMResult:
    t0 = time.monotonic()
    try:
        params: dict[str, Any] = {
            "model": settings.interview_model,
            "max_tokens": max_tokens,
            "betas": ["server-side-fallback-2026-07-01"],
            "fallbacks": "default",
            "system": [{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}],
            "messages": messages,
            "output_config": {
                "effort": effort,
                "format": {"type": "json_schema", "schema": output_json_schema(schema)},
            },
        }
        response = await client(settings).beta.messages.create(**params)
    except anthropic.AuthenticationError as e:
        raise LLMError("authentication failed: check AI_ANTHROPIC_API_KEY") from e
    except anthropic.RateLimitError as e:
        raise LLMError("rate limited") from e
    except anthropic.APIStatusError as e:
        raise LLMError(f"API error {e.status_code}") from e
    except anthropic.APIConnectionError as e:
        raise LLMError("could not reach the model API") from e

    if response.stop_reason in ("refusal", "max_tokens"):
        raise LLMError(f"unusable response: stop_reason={response.stop_reason}")
    text = next((b.text for b in response.content if b.type == "text"), None)
    if text is None:
        raise LLMError("no text block in response")
    try:
        parsed = schema.model_validate_json(text)
    except ValidationError as e:
        raise SchemaError(str(e)[:500], raw=text) from e
    return LLMResult(
        parsed=parsed,
        model=response.model,
        input_tokens=response.usage.input_tokens,
        output_tokens=response.usage.output_tokens,
        latency_ms=int((time.monotonic() - t0) * 1000),
        request_id=getattr(response, "_request_id", None),
        raw=text,
    )


class SchemaError(LLMError):
    """The output did not match the strict schema. Retried once with the error shown to the model."""

    def __init__(self, message: str, raw: str = "") -> None:
        super().__init__(message)
        self.raw = raw
