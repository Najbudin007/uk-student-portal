"""Provider switch in app.llm: OpenAI requests are strict, not stored, and unusable responses raise LLMError."""

from types import SimpleNamespace
from typing import Any

import pytest
from pydantic import SecretStr

from app import llm
from app.config import Settings
from app.evaluation.schema import FollowUpDecision

GOOD = '{"needs_follow_up": true, "reason": "vague", "question": "What makes the UK right for you?"}'


def settings(**over: Any) -> Settings:
    base: dict[str, Any] = {
        "llm_provider": "openai",
        "openai_api_key": SecretStr("sk-test"),
        "openai_model": "gpt-test",
    }
    return Settings(**(base | over))


def response(text: str = GOOD, status: str = "completed", refusal: bool = False, reason: str | None = None) -> Any:
    content = (
        [SimpleNamespace(type="refusal", refusal="no")] if refusal else [SimpleNamespace(type="output_text", text=text)]
    )
    return SimpleNamespace(
        status=status,
        incomplete_details=SimpleNamespace(reason=reason) if reason else None,
        output=[SimpleNamespace(type="reasoning"), SimpleNamespace(type="message", content=content)],
        output_text="" if refusal else text,
        model="gpt-test-2026",
        usage=SimpleNamespace(input_tokens=120, output_tokens=30),
        _request_id="req_1",
    )


class FakeResponses:
    def __init__(self, result: Any) -> None:
        self.result = result
        self.calls: list[dict[str, Any]] = []

    async def create(self, **params: Any) -> Any:
        self.calls.append(params)
        return self.result


@pytest.fixture
def fake(monkeypatch: pytest.MonkeyPatch) -> Any:
    def install(result: Any) -> FakeResponses:
        r = FakeResponses(result)
        monkeypatch.setattr(llm, "_openai", SimpleNamespace(responses=r))
        return r

    return install


async def call(s: Settings) -> llm.LLMResult:
    return await llm.structured(
        s,
        system="SYSTEM",
        messages=[{"role": "user", "content": "hi"}],
        schema=FollowUpDecision,
        effort="low",
        max_tokens=500,
    )


async def test_openai_request_is_strict_and_not_stored(fake: Any) -> None:
    r = fake(response())
    out = await call(settings())
    p = r.calls[0]
    assert p["model"] == "gpt-test" and p["instructions"] == "SYSTEM" and p["store"] is False
    assert p["reasoning"] == {"effort": "low"} and p["max_output_tokens"] == 500
    fmt = p["text"]["format"]
    assert fmt["type"] == "json_schema" and fmt["strict"] is True and fmt["name"] == "FollowUpDecision"
    assert fmt["schema"]["additionalProperties"] is False
    assert isinstance(out.parsed, FollowUpDecision) and out.model == "gpt-test-2026" and out.input_tokens == 120


@pytest.mark.parametrize(
    "bad", [response(refusal=True), response(status="incomplete", reason="max_output_tokens"), response(text="")]
)
async def test_openai_unusable_responses_raise(fake: Any, bad: Any) -> None:
    fake(bad)
    with pytest.raises(llm.LLMError):
        await call(settings())


async def test_openai_schema_mismatch_is_retryable_schema_error(fake: Any) -> None:
    fake(response(text='{"needs_follow_up": "maybe"}'))
    with pytest.raises(llm.SchemaError) as e:
        await call(settings())
    assert e.value.raw


async def test_anthropic_stays_the_default(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[str] = []

    async def fake_anthropic(*args: Any) -> Any:
        seen.append("anthropic")
        return None

    monkeypatch.setattr(llm, "_anthropic_structured", fake_anthropic)
    await llm.structured(Settings(_env_file=None), system="s", messages=[], schema=FollowUpDecision, effort="low")  # type: ignore[call-arg]
    assert seen == ["anthropic"]


def test_evaluator_model_follows_provider() -> None:
    assert settings().evaluator_model == "gpt-test"
    assert Settings(_env_file=None).evaluator_model == "claude-opus-5-5"  # type: ignore[call-arg]
    assert not Settings(_env_file=None, llm_provider="openai").llm_configured  # type: ignore[call-arg]
