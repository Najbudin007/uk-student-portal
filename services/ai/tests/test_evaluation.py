"""Evaluation pipeline unit tests: no network, the model is faked."""

import json
from typing import Any

import pytest

from app.config import Settings
from app.evaluation import delivery, engine, scoring
from app.evaluation.engine import AnswerInput, EvaluationFailed, evaluate_answer
from app.evaluation.schema import AnswerJudgement, output_json_schema
from app.evaluation.validate import check_answer, normalise
from app.llm import LLMResult
from app.transcription import interpret

TRANSCRIPT = (
    "I chose data science because I worked for two years as a junior analyst at Nabil Bank in Kathmandu. "
    "My tuition fee is 17,500 pounds and my father, who runs a hardware shop, is paying for it. "
    "The module Machine Learning will help me build credit risk models when I go back."
)
PROFILE = {
    "tuition_minor": 1_750_000,
    "currency": "GBP",
    "sponsor_relation": "father",
    "course_name": "MSc Data Science",
}
WEIGHTS = {
    "relevance": 0.15,
    "knowledge": 0.2,
    "specificity": 0.15,
    "consistency": 0.2,
    "structure": 0.1,
    "communication": 0.1,
    "delivery": 0.1,
}


def judgement(**over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "criteria": [
            {
                "key": k,
                "level": 4,
                "evidence": ["worked for two years as a junior analyst at Nabil Bank"],
                "reason": "Specific and relevant.",
            }
            for k in ("relevance", "knowledge", "specificity", "consistency", "structure", "communication")
        ],
        "strengths": ["Names a real job and employer"],
        "weaknesses": ["Only one module named"],
        "should_cover": ["A second module and why it matters", "How the course links to the bank role"],
        "keep_phrases": ["junior analyst at Nabil Bank"],
        "red_flags": [],
        "unverifiable_claims": [],
        "feedback": 'You gave a clear reason: "junior analyst at Nabil Bank". Add a second module.',
        "confidence": "high",
        "low_confidence_reason": None,
    }
    base.update(over)
    return base


def answer(**over: Any) -> AnswerInput:
    base: dict[str, Any] = dict(
        interview_type="uk_pre_cas",
        topic="Why this course",
        question="Why did you choose this course?",
        assessor_guidance=None,
        profile=PROFILE,
        verified_facts={"facts": [{"key": "ukvi_maintenance_outside_london"}]},
        earlier=[],
        transcript=TRANSCRIPT,
        transcript_confidence=0.94,
        low_transcript_confidence=False,
        duration_ms=45_000,
        limit_seconds=120,
    )
    base.update(over)
    return AnswerInput(**base)


class FakeModel:
    def __init__(self, outputs: list[dict[str, Any]]) -> None:
        self.outputs = outputs
        self.calls: list[list[dict[str, str]]] = []

    async def __call__(
        self,
        settings: Settings,
        *,
        system: str,
        messages: list[dict[str, str]],
        schema: Any,
        effort: str,
        max_tokens: int = 0,
    ) -> LLMResult:
        self.calls.append(list(messages))
        raw = json.dumps(self.outputs[min(len(self.calls) - 1, len(self.outputs) - 1)])
        return LLMResult(
            parsed=schema.model_validate_json(raw),
            model="claude-opus-5-5",
            input_tokens=100,
            output_tokens=50,
            latency_ms=10,
            request_id="r",
            raw=raw,
        )


@pytest.fixture
def settings() -> Settings:
    return Settings()


def test_schema_is_strict_and_structured_output_friendly() -> None:
    s = output_json_schema(AnswerJudgement)
    text = json.dumps(s)
    assert '"additionalProperties": false' in text and "minLength" not in text and "maximum" not in text
    assert set(s["required"]) == set(AnswerJudgement.model_fields)
    with pytest.raises(ValueError):
        AnswerJudgement.model_validate_json(json.dumps(judgement(extra_field=1)))
    with pytest.raises(ValueError):
        AnswerJudgement.model_validate_json(json.dumps(judgement(criteria=judgement()["criteria"][:5])))


def test_evidence_must_be_the_students_own_words() -> None:
    j = AnswerJudgement.model_validate_json(json.dumps(judgement()))
    j.criteria[0].evidence = ["I have always dreamed of studying in London"]  # invented
    out = check_answer(j, TRANSCRIPT, profile_keys=set(PROFILE), earlier_positions=set(), fact_keys=set())
    assert any("relevance" in p for p in out.problems)
    # Punctuation, case and curly quotes don't matter; the words do.
    assert normalise("“My tuition fee is 17,500 Pounds”") in normalise(TRANSCRIPT)


def test_red_flags_need_evidence_and_a_real_reference() -> None:
    flag = {
        "type": "sponsor_inconsistency",
        "severity": "high",
        "evidence": "my father, who runs a hardware shop",
        "conflicts_with": {"source": "application", "ref": "no_such_field"},
        "explanation": "Sponsor differs.",
    }
    j = AnswerJudgement.model_validate_json(json.dumps(judgement(red_flags=[flag])))
    out = check_answer(j, TRANSCRIPT, profile_keys=set(PROFILE), earlier_positions=set(), fact_keys=set())
    assert out.judgement.red_flags == [] and "red_flag_without_valid_evidence_dropped" in out.review_reasons
    flag["conflicts_with"] = {"source": "application", "ref": "sponsor_relation"}
    j = AnswerJudgement.model_validate_json(json.dumps(judgement(red_flags=[flag])))
    assert (
        len(
            check_answer(
                j, TRANSCRIPT, profile_keys=set(PROFILE), earlier_positions=set(), fact_keys=set()
            ).judgement.red_flags
        )
        == 1
    )


@pytest.mark.parametrize(
    ("field", "value", "problem"),
    [
        ("feedback", "Answer like this and you will definitely pass the interview.", "outcome"),
        ("feedback", "Your visa will be approved if you say this.", "outcome"),
        ("feedback", "Work on your accent so the officer understands you.", "accent"),
        ("strengths", ["Professional appearance on camera"], "accent"),
        (
            "should_cover",
            [
                "I chose this course because I have always wanted to work in data science"
                " at a big international bank in London"
            ],
            "scripted",
        ),
    ],
)
def test_guardrails(field: str, value: Any, problem: str) -> None:
    j = AnswerJudgement.model_validate_json(json.dumps(judgement(**{field: value})))
    out = check_answer(j, TRANSCRIPT, profile_keys=set(PROFILE), earlier_positions=set(), fact_keys=set())
    assert any(problem in p for p in out.problems)


async def test_scores_are_computed_in_code_from_levels(settings: Settings, monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeModel([judgement()])
    monkeypatch.setattr(engine, "structured", fake)
    o = await evaluate_answer(settings, answer(), WEIGHTS)
    by = {c["key"]: c for c in o.criteria}
    assert by["relevance"]["score"] == scoring.LEVEL_SCORE[4] and by["delivery"]["measured"] is True
    assert o.score == scoring.weighted({k: v["score"] for k, v in by.items()}, WEIGHTS)
    assert o.model == "claude-opus-5-5" and o.prompt_version and o.llm_attempts == 1 and not o.needs_review


async def test_retries_once_with_the_checks_feedback_then_gives_up(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    bad = judgement(feedback="Say exactly this and you will definitely pass.")
    fake = FakeModel([bad, judgement()])
    monkeypatch.setattr(engine, "structured", fake)
    o = await evaluate_answer(settings, answer(), WEIGHTS)
    assert (
        len(fake.calls) == 2
        and "rejected by automatic checks" in fake.calls[1][-1]["content"]
        and "guardrail_retry" in o.review_reasons
        and o.needs_review
    )

    monkeypatch.setattr(engine, "structured", FakeModel([bad, bad]))
    with pytest.raises(EvaluationFailed):
        await evaluate_answer(settings, answer(), WEIGHTS)


async def test_low_transcript_confidence_never_lowers_communication(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    low = judgement()
    for c in low["criteria"]:
        if c["key"] == "communication":
            c["level"] = 1
    monkeypatch.setattr(engine, "structured", FakeModel([low]))
    o = await evaluate_answer(settings, answer(low_transcript_confidence=True, transcript_confidence=0.6), WEIGHTS)
    comm = next(c for c in o.criteria if c["key"] == "communication")
    assert comm["score"] is None and o.needs_review and "low_transcription_confidence" in o.review_reasons

    monkeypatch.setattr(engine, "structured", FakeModel([judgement()]))
    clean = await evaluate_answer(settings, answer(), WEIGHTS)
    assert o.score >= clean.score - 1  # dropping communication did not pull the answer down


async def test_too_short_answers_are_not_sent_to_the_model(settings: Settings, monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeModel([judgement()])
    monkeypatch.setattr(engine, "structured", fake)
    o = await evaluate_answer(settings, answer(transcript="Um, yes.", duration_ms=4000), WEIGHTS)
    assert fake.calls == [] and o.verdict == "weak" and "no_answer" in o.review_reasons


def test_padding_an_answer_never_raises_delivery() -> None:
    concise = delivery.delivery_level(delivery.metrics(TRANSCRIPT, 40_000, 120))[0]
    padded_text = TRANSCRIPT + " " + " ".join(["As I said, it is a very good course and a very good university."] * 25)
    padded = delivery.delivery_level(delivery.metrics(padded_text, 119_800, 120))[0]
    assert padded < concise


def test_readiness_caps_for_red_flags_and_incomplete_interviews() -> None:
    rubric = [{"key": k, "label": k, "weight": w} for k, w in WEIGHTS.items()]
    strong = [dict.fromkeys(WEIGHTS, 95)] * 3
    assert scoring.session_score(strong, rubric, has_high_red_flag=False, answered=3, expected=3).readiness == "ready"
    capped = scoring.session_score(strong, rubric, has_high_red_flag=True, answered=3, expected=3)
    assert capped.readiness == "borderline" and capped.caps == ["high_severity_red_flag"] and capped.overall == 95
    assert (
        scoring.session_score(strong, rubric, has_high_red_flag=False, answered=3, expected=4).readiness == "borderline"
    )


def test_transcript_confidence_flags_unsure_audio() -> None:
    def payload(confs: list[float]) -> dict[str, Any]:
        words = [
            {"word": f"w{i}", "punctuated_word": f"w{i}", "start": i, "end": i + 0.5, "confidence": c}
            for i, c in enumerate(confs)
        ]
        words.append({"word": "um", "start": 99, "end": 99.2, "confidence": 0.99})
        return {
            "metadata": {"duration": 30.0, "request_id": "dg-1"},
            "results": {"channels": [{"alternatives": [{"transcript": "x y z", "confidence": 0.9, "words": words}]}]},
        }

    good = interpret(payload([0.97] * 20), 0.8, "nova-3")
    assert not good.low_confidence and good.filler_count == 1 and good.word_count == 20 and good.request_id == "dg-1"
    assert interpret(payload([0.97] * 14 + [0.3] * 6), 0.8, "nova-3").low_confidence
