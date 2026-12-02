"""
Strict output schema for one answer's evaluation.

The model returns levels (1-5) and verbatim evidence; it never returns scores or a total. Scores are derived in code
(scoring.py) from fixed anchors and the rubric weights, so they are consistent and auditable.
"""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

PROMPT_VERSION = "answer-eval-2026-12-02.1"
FOLLOW_UP_PROMPT_VERSION = "follow-up-2026-12-02.1"

# Criteria the model scores. "delivery" (organisation and delivery) is computed from timing metrics instead, so that
# long answers are never rewarded for length (delivery.py).
MODEL_CRITERIA = ("relevance", "knowledge", "specificity", "consistency", "structure", "communication")
ALL_CRITERIA = (*MODEL_CRITERIA, "delivery")

RedFlagType = Literal[
    "tuition_mismatch",
    "funding_inconsistency",
    "sponsor_inconsistency",
    "settlement_intent",
    "work_intent",
    "agent_choice",
    "course_knowledge_gap",
    "university_knowledge_gap",
    "visa_rule_error",
    "contradicts_earlier_answer",
    "study_gap_unexplained",
    "other",
]
RED_FLAG_TYPES: tuple[str, ...] = RedFlagType.__args__  # type: ignore[attr-defined]

Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=300)]
Quote = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=400)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class CriterionJudgement(Strict):
    key: Literal["relevance", "knowledge", "specificity", "consistency", "structure", "communication"]
    level: int = Field(ge=1, le=5)
    evidence: list[Quote] = Field(min_length=1, max_length=3)
    reason: Short


class ConflictRef(Strict):
    source: Literal["application", "earlier_answer", "verified_fact"]
    ref: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class RedFlag(Strict):
    type: RedFlagType
    severity: Literal["high", "medium"]
    evidence: Quote
    conflicts_with: ConflictRef | None
    explanation: Short


class AnswerJudgement(Strict):
    criteria: list[CriterionJudgement] = Field(min_length=6, max_length=6)
    strengths: list[Short] = Field(max_length=3)
    weaknesses: list[Short] = Field(max_length=3)
    should_cover: list[Short] = Field(min_length=1, max_length=4)
    keep_phrases: list[Quote] = Field(max_length=3)
    red_flags: list[RedFlag] = Field(max_length=4)
    unverifiable_claims: list[Short] = Field(max_length=3)
    feedback: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=700)]
    confidence: Literal["high", "medium", "low"]
    low_confidence_reason: Short | None


class FollowUpDecision(Strict):
    needs_follow_up: bool
    reason: Literal["vague", "inconsistent_with_application", "incomplete", "contradicts_earlier_answer", "none"]
    question: Annotated[str, StringConstraints(strip_whitespace=True, max_length=240)] | None


def output_json_schema(model: type[BaseModel]) -> dict[str, Any]:
    """
    JSON schema for structured outputs. Structured outputs support a subset of JSON Schema, so numeric/length bounds
    are kept in Pydantic (checked after parsing) and the schema keeps types, enums, required keys and no extras.
    """

    def clean(node: Any) -> Any:
        if isinstance(node, dict):
            out = {
                k: clean(v)
                for k, v in node.items()
                if k not in ("title", "minLength", "maxLength", "minimum", "maximum", "minItems", "maxItems", "default")
            }
            if out.get("type") == "object":
                out["additionalProperties"] = False
                out["required"] = list(out.get("properties", {}).keys())
            return out
        if isinstance(node, list):
            return [clean(v) for v in node]
        return node

    return clean(model.model_json_schema())  # type: ignore[no-any-return]
