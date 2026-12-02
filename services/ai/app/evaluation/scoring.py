"""
Deterministic scoring (decision 2026-12-02: "calculate the final interview score in the backend using the approved
weights"). The model gives levels with evidence; this module turns them into numbers. Same input, same score.
"""

from dataclasses import dataclass, field
from typing import Any

# Fixed anchors: what each level is worth. Level 3 ("adequate") sits on the borderline band, level 4 on "ready".
LEVEL_SCORE = {1: 10, 2: 30, 3: 55, 4: 75, 5: 95}
BANDS = {"ready": 75, "borderline": 55}
SCORING_VERSION = "scoring-2026-12-02.1"


def level_score(level: int) -> int:
    return LEVEL_SCORE[level]


def readiness(score: int) -> str:
    return "ready" if score >= BANDS["ready"] else "borderline" if score >= BANDS["borderline"] else "not_ready"


def verdict(score: int) -> str:
    return "strong" if score >= BANDS["ready"] else "adequate" if score >= BANDS["borderline"] else "weak"


def weighted(scores: dict[str, int | None], weights: dict[str, float]) -> int:
    """Weighted mean over the criteria that have a score (a criterion can be unscored, e.g. low-confidence audio)."""
    used = {k: v for k, v in scores.items() if v is not None and k in weights}
    total = sum(weights[k] for k in used)
    if total <= 0:
        return 0
    return round(sum(weights[k] * v for k, v in used.items()) / total)


@dataclass
class SessionScore:
    overall: int
    readiness: str
    criteria: list[dict[str, Any]]
    caps: list[str] = field(default_factory=list)
    snapshot: dict[str, Any] = field(default_factory=dict)


def session_score(
    answers: list[dict[str, int | None]],
    rubric: list[dict[str, Any]],
    *,
    has_high_red_flag: bool,
    answered: int,
    expected: int,
) -> SessionScore:
    """
    Criterion score = mean over answers that scored it. Overall = rubric-weighted mean of criterion scores.
    Readiness caps (shown to the student, stored in the snapshot):
      - a high-severity red flag caps readiness at "borderline" (one serious contradiction fails real interviews);
      - an incomplete interview (questions left unanswered) is capped at "borderline".
    """
    weights = {c["key"]: float(c["weight"]) for c in rubric}
    criteria: list[dict[str, Any]] = []
    per_criterion: dict[str, int | None] = {}
    for c in rubric:
        vals = [a[c["key"]] for a in answers if a.get(c["key"]) is not None]
        score = round(sum(v for v in vals if v is not None) / len(vals)) if vals else None
        per_criterion[c["key"]] = score
        criteria.append(
            {
                "key": c["key"],
                "label": c["label"],
                "weight": weights[c["key"]],
                "score": score,
                "answers_scored": len(vals),
            }
        )
    overall = weighted(per_criterion, weights)
    band = readiness(overall)
    caps: list[str] = []
    if band == "ready" and has_high_red_flag:
        band, caps = "borderline", [*caps, "high_severity_red_flag"]
    if band == "ready" and answered < expected:
        band, caps = "borderline", [*caps, "incomplete_interview"]
    snapshot = {
        "scoring_version": SCORING_VERSION,
        "weights": weights,
        "level_scores": LEVEL_SCORE,
        "bands": BANDS,
        "caps_applied": caps,
        "answered": answered,
        "expected": expected,
        "aggregation": "criterion = mean over answers; overall = weighted mean of criteria",
    }
    return SessionScore(overall, band, criteria, caps, snapshot)
