"""
Evaluate ONE answer: model judgement (levels + verbatim evidence) -> strict schema -> evidence & guardrail checks ->
deterministic scores. Used by the session pipeline and, statelessly, by calibration.
"""

from dataclasses import dataclass, field
from typing import Any

from app.config import Settings
from app.evaluation import delivery, scoring
from app.evaluation.prompt import EVALUATOR_SYSTEM, evaluator_user_message, retry_note
from app.evaluation.schema import MODEL_CRITERIA, PROMPT_VERSION, AnswerJudgement
from app.evaluation.validate import check_answer
from app.llm import LLMError, LLMResult, SchemaError, structured

MAX_LLM_ATTEMPTS = 2
CONFIDENCE = {"high": 0.9, "medium": 0.75, "low": 0.5}
MIN_WORDS_TO_JUDGE = 8


@dataclass
class AnswerInput:
    interview_type: str
    topic: str
    question: str
    assessor_guidance: str | None
    profile: dict[str, Any]
    verified_facts: dict[str, Any]
    earlier: list[dict[str, Any]]  # [{position, question, transcript}]
    transcript: str
    transcript_confidence: float | None
    low_transcript_confidence: bool
    duration_ms: int
    limit_seconds: int
    filler_count: int | None = None


@dataclass
class AnswerOutcome:
    score: int
    verdict: str
    criteria: list[dict[str, Any]]  # [{key, label?, level, score, evidence, reason}] incl. delivery
    strengths: list[str]
    weaknesses: list[str]
    should_cover: list[str]
    keep_phrases: list[str]
    red_flags: list[dict[str, Any]]
    unverifiable_claims: list[str]
    feedback: str
    confidence: float
    needs_review: bool
    review_reasons: list[str]
    model: str | None
    prompt_version: str
    llm_attempts: int
    usage: list[LLMResult] = field(default_factory=list)


class EvaluationFailed(Exception):
    """Could not get a valid, evidence-backed evaluation for this answer. The pipeline retries later."""


async def evaluate_answer(settings: Settings, a: AnswerInput, weights: dict[str, float]) -> AnswerOutcome:
    m = delivery.metrics(a.transcript, a.duration_ms, a.limit_seconds, a.filler_count)
    d_level, d_reason, d_evidence = delivery.delivery_level(m)
    delivery_row = {
        "key": "delivery",
        "level": d_level,
        "score": scoring.level_score(d_level),
        "evidence": d_evidence,
        "reason": d_reason,
        "measured": True,
    }

    if m.word_count < MIN_WORDS_TO_JUDGE:
        return _no_answer(a, delivery_row, weights)

    note = None
    if a.low_transcript_confidence:
        note = (
            "Speech recognition was unsure about parts of this answer; some words may be wrong. "
            "Do not penalise likely recognition errors."
        )
    messages: list[dict[str, str]] = [
        {
            "role": "user",
            "content": evaluator_user_message(
                interview_type=a.interview_type,
                topic=a.topic,
                question=a.question,
                assessor_guidance=a.assessor_guidance,
                profile=a.profile,
                verified_facts=a.verified_facts,
                earlier=a.earlier,
                transcript=a.transcript,
                transcript_note=note,
                duration_seconds=m.duration_seconds,
                limit_seconds=a.limit_seconds,
            ),
        }
    ]
    usage: list[LLMResult] = []
    review: list[str] = []
    problems: list[str] = []
    for attempt in range(1, MAX_LLM_ATTEMPTS + 1):
        try:
            result = await structured(
                settings,
                system=EVALUATOR_SYSTEM,
                messages=messages,
                schema=AnswerJudgement,
                effort=settings.evaluation_effort,
            )
        except SchemaError as e:
            problems = [f"schema: {e}"]
            messages += [
                {"role": "assistant", "content": e.raw or "{}"},
                {"role": "user", "content": retry_note(problems)},
            ]
            review.append("schema_retry")
            continue
        usage.append(result)
        assert isinstance(result.parsed, AnswerJudgement)
        checked = check_answer(
            result.parsed,
            a.transcript,
            profile_keys=set(a.profile.keys()),
            earlier_positions={int(e["position"]) for e in a.earlier},
            fact_keys={f["key"] for f in a.verified_facts.get("facts", [])},
        )
        if checked.problems:
            problems = checked.problems
            messages += [
                {"role": "assistant", "content": result.raw},
                {"role": "user", "content": retry_note(problems)},
            ]
            review.append("guardrail_retry")
            continue
        return _outcome(
            a, checked.judgement, delivery_row, weights, result, usage, attempt, review + checked.review_reasons
        )
    raise EvaluationFailed("; ".join(problems)[:300] or "no valid evaluation")


def _outcome(
    a: AnswerInput,
    j: AnswerJudgement,
    delivery_row: dict[str, Any],
    weights: dict[str, float],
    result: LLMResult,
    usage: list[LLMResult],
    attempts: int,
    review: list[str],
) -> AnswerOutcome:
    criteria: list[dict[str, Any]] = []
    for key in MODEL_CRITERIA:
        c = next(x for x in j.criteria if x.key == key)
        row = {
            "key": key,
            "level": c.level,
            "score": scoring.level_score(c.level),
            "evidence": c.evidence,
            "reason": c.reason,
        }
        if key == "communication" and a.low_transcript_confidence:
            # 12 §8.5.5: an unsure transcript never lowers English communication. Not scored for this answer.
            row.update(
                {
                    "score": None,
                    "level": None,
                    "reason": "Not scored: the transcript may be inaccurate, so we did not judge communication on it.",
                }
            )
        criteria.append(row)
    criteria.append(delivery_row)
    score = scoring.weighted({c["key"]: c["score"] for c in criteria}, weights)

    confidence = CONFIDENCE[j.confidence]
    if a.low_transcript_confidence:
        confidence = min(confidence, 0.6)
        review.append("low_transcription_confidence")
    if a.transcript_confidence is not None:
        confidence = min(confidence, max(0.0, float(a.transcript_confidence)))
    return AnswerOutcome(
        score=score,
        verdict=scoring.verdict(score),
        criteria=criteria,
        strengths=j.strengths,
        weaknesses=j.weaknesses,
        should_cover=j.should_cover,
        keep_phrases=j.keep_phrases,
        red_flags=[f.model_dump() for f in j.red_flags],
        unverifiable_claims=j.unverifiable_claims,
        feedback=j.feedback,
        confidence=round(confidence, 3),
        needs_review=bool(review) or confidence < 0.7,
        review_reasons=sorted(set(review)),
        model=result.model,
        prompt_version=PROMPT_VERSION,
        llm_attempts=attempts,
        usage=usage,
    )


def _no_answer(a: AnswerInput, delivery_row: dict[str, Any], weights: dict[str, float]) -> AnswerOutcome:
    """Almost nothing was said: score from the facts, without the model, and say so plainly."""
    said = a.transcript.strip() or "(nothing was said)"
    criteria: list[dict[str, Any]] = [
        {
            "key": k,
            "level": 1,
            "score": scoring.level_score(1),
            "evidence": [said[:200]],
            "reason": "The answer was too short to show this.",
        }
        for k in MODEL_CRITERIA
    ]
    if a.low_transcript_confidence:
        criteria[MODEL_CRITERIA.index("communication")].update(
            {"score": None, "level": None, "reason": "Not scored: the transcript may be inaccurate."}
        )
    criteria.append(delivery_row)
    score = scoring.weighted({c["key"]: c["score"] for c in criteria}, weights)
    reasons = ["no_answer"] + (["low_transcription_confidence"] if a.low_transcript_confidence else [])
    return AnswerOutcome(
        score=score,
        verdict="weak",
        criteria=criteria,
        strengths=[],
        weaknesses=["The answer was too short to assess."],
        should_cover=["A direct answer to the question", "One concrete reason or example"],
        keep_phrases=[],
        red_flags=[],
        unverifiable_claims=[],
        feedback="We could not hear enough of an answer here to give detailed feedback. In the real interview, "
        "always give a direct answer with at least one reason, even if you are unsure.",
        confidence=0.6 if a.low_transcript_confidence else 0.9,
        needs_review=a.low_transcript_confidence,
        review_reasons=reasons,
        model=None,
        prompt_version=PROMPT_VERSION,
        llm_attempts=0,
    )


__all__ = ["AnswerInput", "AnswerOutcome", "EvaluationFailed", "LLMError", "evaluate_answer"]
