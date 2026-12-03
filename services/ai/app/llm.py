"""
Model calls with structured outputs. `AI_LLM_PROVIDER` picks Anthropic (default) or OpenAI; callers never see which.

Both providers:
- constrain output with the same strict JSON schema, then validate again with strict Pydantic models;
- get the same system prompt, messages and reasoning effort, and return the same LLMResult.

Anthropic (docs: claude-api skill, Python): server-side refusal fallback is on (beta server-side-fallback-2026-07-01,
fallbacks "default") and the fixed system prompt is cached.
OpenAI: Responses API with a strict json_schema format; `store=False` so transcripts aren't kept on OpenAI's side for
later retrieval. Prompt caching is automatic.
"""

import time
from dataclasses import dataclass
from typing import Any

import anthropic
import openai
from pydantic import BaseModel, ValidationError

from app.config import Settings
from app.evaluation.schema import output_json_schema


class LLMError(Exception):
    """The model call failed or returned something unusable. Retryable by the caller."""


class SchemaError(LLMError):
    """The output did not match the strict schema. Retried once with the error shown to the model."""

    def __init__(self, message: str, raw: str = "") -> None:
        super().__init__(message)
        self.raw = raw


@dataclass
class LLMResult:
    parsed: BaseModel
    model: str
    input_tokens: int
    output_tokens: int
    latency_ms: int
    request_id: str | None
    raw: str = ""


_anthropic: anthropic.AsyncAnthropic | None = None
_openai: openai.AsyncOpenAI | None = None


def client(settings: Settings) -> anthropic.AsyncAnthropic:
    global _anthropic
    if _anthropic is None:
        key = settings.anthropic_api_key.get_secret_value() if settings.anthropic_api_key else None
        # With no key set, the SDK falls back to ANTHROPIC_API_KEY / an `ant auth login` profile.
        _anthropic = (
            anthropic.AsyncAnthropic(api_key=key, max_retries=2, timeout=settings.llm_timeout_seconds)
            if key
            else anthropic.AsyncAnthropic(max_retries=2, timeout=settings.llm_timeout_seconds)
        )
    return _anthropic


def openai_client(settings: Settings) -> openai.AsyncOpenAI:
    global _openai
    if _openai is None:
        key = settings.openai_api_key.get_secret_value() if settings.openai_api_key else None
        if not key:
            raise LLMError("authentication failed: AI_OPENAI_API_KEY is not set")
        _openai = openai.AsyncOpenAI(api_key=key, max_retries=2, timeout=settings.llm_timeout_seconds)
    return _openai


def _parse[T: BaseModel](schema: type[T], text: str) -> T:
    try:
        return schema.model_validate_json(text)
    except ValidationError as e:
        raise SchemaError(str(e)[:500], raw=text) from e


async def structured[T: BaseModel](
    settings: Settings,
    *,
    system: str,
    messages: list[dict[str, str]],
    schema: type[T],
    effort: str,
    max_tokens: int = 16000,
) -> LLMResult:
    if settings.llm_provider == "openai":
        return await _openai_structured(settings, system, messages, schema, effort, max_tokens)
    return await _anthropic_structured(settings, system, messages, schema, effort, max_tokens)


async def _anthropic_structured[T: BaseModel](
    settings: Settings, system: str, messages: list[dict[str, str]], schema: type[T], effort: str, max_tokens: int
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
    return LLMResult(
        parsed=_parse(schema, text),
        model=response.model,
        input_tokens=response.usage.input_tokens,
        output_tokens=response.usage.output_tokens,
        latency_ms=int((time.monotonic() - t0) * 1000),
        request_id=getattr(response, "_request_id", None),
        raw=text,
    )


async def _openai_structured[T: BaseModel](
    settings: Settings, system: str, messages: list[dict[str, str]], schema: type[T], effort: str, max_tokens: int
) -> LLMResult:
    t0 = time.monotonic()
    try:
        params: dict[str, Any] = {
            "model": settings.openai_model,
            "instructions": system,
            "input": [{"role": m["role"], "content": m["content"]} for m in messages],
            "reasoning": {"effort": effort},
            "max_output_tokens": max_tokens,
            "store": False,
            "text": {
                "format": {
                    "type": "json_schema",
                    "name": schema.__name__,
                    "schema": output_json_schema(schema),
                    "strict": True,
                }
            },
        }
        response: Any = await openai_client(settings).responses.create(**params)
    except openai.AuthenticationError as e:
        raise LLMError("authentication failed: check AI_OPENAI_API_KEY") from e
    except openai.RateLimitError as e:
        raise LLMError("rate limited") from e
    except openai.APIStatusError as e:
        raise LLMError(f"API error {e.status_code}") from e
    except openai.APIConnectionError as e:
        raise LLMError("could not reach the model API") from e

    if response.status != "completed":
        reason = response.incomplete_details.reason if response.incomplete_details else response.status
        raise LLMError(f"unusable response: status={reason}")
    for item in response.output:
        if item.type == "message" and any(c.type == "refusal" for c in item.content):
            raise LLMError("unusable response: refusal")
    text = response.output_text
    if not text:
        raise LLMError("no text in response")
    usage = response.usage
    return LLMResult(
        parsed=_parse(schema, text),
        model=response.model,
        input_tokens=usage.input_tokens if usage else 0,
        output_tokens=usage.output_tokens if usage else 0,
        latency_ms=int((time.monotonic() - t0) * 1000),
        request_id=getattr(response, "_request_id", None),
        raw=text,
    )
