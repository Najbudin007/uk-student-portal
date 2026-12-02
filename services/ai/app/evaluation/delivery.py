"""
Organisation and delivery, computed from timing metrics only (docs/spec/12 §8.2 "uses the time well, not too short or
too long"). Deterministic on purpose: the model never sees a reason to reward length, and long answers can't score
higher than concise complete ones.
"""

import re
from dataclasses import dataclass

# Only hesitation sounds: words like "like" or "actually" are often used correctly, so they are not counted.
FILLERS = re.compile(r"\b(um+|uh+|erm+|er|ah+|hmm+)\b", re.IGNORECASE)


@dataclass(frozen=True)
class DeliveryMetrics:
    word_count: int
    duration_seconds: float
    limit_seconds: float
    words_per_minute: float | None
    filler_count: int
    timed_out: bool


def metrics(text: str, duration_ms: int, limit_seconds: int, filler_count: int | None = None) -> DeliveryMetrics:
    words = len(re.findall(r"\b[\w'’-]+\b", text))
    seconds = max(0.0, duration_ms / 1000)
    wpm = round(words / (seconds / 60), 1) if seconds >= 5 else None
    fillers = filler_count if filler_count is not None else len(FILLERS.findall(text))
    return DeliveryMetrics(words, seconds, float(limit_seconds), wpm, fillers, seconds >= limit_seconds - 0.5)


def delivery_level(m: DeliveryMetrics) -> tuple[int, str, list[str]]:
    """Returns (level 1-5, reason, evidence lines). Evidence is measured from the answer, not judged."""
    evidence = [f"{m.word_count} words in {m.duration_seconds:.0f} s (limit {m.limit_seconds:.0f} s)"]
    if m.words_per_minute is not None:
        evidence.append(f"{m.words_per_minute:.0f} words per minute")
    if m.filler_count:
        evidence.append(f"{m.filler_count} filler words")

    if m.word_count < 25:
        return 1, "Very short answer: not enough to show what you know.", evidence
    if m.word_count < 45:
        level, reason = 2, "Short answer: add a reason and an example."
    elif m.word_count > 320:
        # Long answers are capped: more words are not a better answer.
        level, reason = 3, "Long answer: the main point gets lost. Aim for 1 to 2 minutes."
    else:
        level, reason = 4, "A good length for the question."

    if m.timed_out:
        level, reason = min(level, 3), "Ran out of time before finishing. Practise getting to the point sooner."
    fillers_per_100 = 100 * m.filler_count / max(1, m.word_count)
    if fillers_per_100 > 8:
        level, reason = max(1, level - 1), reason + " Many filler words."
    if m.words_per_minute is not None and (m.words_per_minute < 70 or m.words_per_minute > 190):
        level, reason = max(1, level - 1), reason + " Pace was hard to follow."
    if level == 4 and fillers_per_100 <= 3 and not m.timed_out and 45 <= m.word_count <= 260:
        level, reason = 5, "Clear, well-paced answer of the right length."
    return level, reason, evidence
