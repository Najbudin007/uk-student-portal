"""
Post-generation checks on one answer's evaluation. Two kinds:

1. Evidence (decision 2026-12-02): every criterion must quote the student's actual words. Quotes are checked against
   the transcript; a quote that isn't there is dropped. A criterion left with no real evidence fails the evaluation,
   which is retried once and, if it fails again, is not used.
2. Guardrails (rules 6, 13, 14; docs/spec/12 §8.5.4): no outcome guarantees, no scripted answers in the student's
   voice, nothing about accent, appearance, ethnicity, skin tone, gender, religion or nationality.
"""

import re
import unicodedata
from dataclasses import dataclass, field

from app.evaluation.schema import AnswerJudgement, FollowUpDecision

# Rule 6: never say a student will be admitted, get a CAS, pass, or get a visa.
OUTCOME = re.compile(
    r"\b(guarantee[sd]?|guaranteed|100\s*%|certain(ly)? (to )?(pass|get|be))\b"
    r"|\b(you|they|he|she) (will|'ll|are going to|is going to) (definitely |certainly |surely )?"
    r"(pass|get (the |a |your )?(cas|visa|offer)|be (admitted|accepted|approved|granted)|succeed)\b"
    r"|\b(your|the) (visa|cas|application) (will|is going to) be (approved|granted|issued|accepted)\b"
    r"|\bwill (definitely|certainly) (pass|be approved|get)\b",
    re.IGNORECASE,
)
# Rule 14: comprehensibility only. Never accent, appearance, ethnicity, skin tone, gender, religion or nationality.
PROTECTED = re.compile(
    r"\b(accent|accented|pronunciation|native speaker|non-native|appearance|dressed|clothing|attire|outfit|"
    r"skin|complexion|ethnic(ity)?|race|racial|gender|religio(n|us)|caste|nationality|hijab|turban|beard|hairstyle|"
    r"attractive|body language)\b",
    re.IGNORECASE,
)
FIRST_PERSON = re.compile(r"\b(i|i'm|i am|my|me|i've|i'll|i would|i will)\b", re.IGNORECASE)


def normalise(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).lower().replace("’", "'").replace("‘", "'")
    text = re.sub(r"[^\w'£$%.]+", " ", text)
    text = re.sub(r"(?<!\d)\.|\.(?!\d)", " ", text)  # drop sentence dots, keep decimals like 6.5
    return re.sub(r"\s+", " ", text).strip()


def in_transcript(quote: str, transcript_norm: str) -> bool:
    q = normalise(quote.strip(" \"“”'…"))
    return len(q) >= 2 and q in transcript_norm


@dataclass
class Checked:
    judgement: AnswerJudgement
    problems: list[str] = field(default_factory=list)  # make the evaluation fail -> retry
    review_reasons: list[str] = field(default_factory=list)  # usable, but staff should look


def check_answer(
    j: AnswerJudgement,
    transcript: str,
    *,
    profile_keys: set[str],
    earlier_positions: set[int],
    fact_keys: set[str],
) -> Checked:
    t = normalise(transcript)
    out = Checked(j.model_copy(deep=True))
    jj = out.judgement

    keys = [c.key for c in jj.criteria]
    if sorted(keys) != sorted(set(keys)) or len(set(keys)) != 6:
        out.problems.append("criteria must contain each of the six criteria exactly once")

    dropped = 0
    for c in jj.criteria:
        real = [q for q in c.evidence if in_transcript(q, t)]
        dropped += len(c.evidence) - len(real)
        c.evidence = real
        if not real:
            out.problems.append(f"criterion '{c.key}' has no evidence quoted verbatim from the transcript")
    if dropped:
        out.review_reasons.append("evidence_quotes_dropped")

    jj.keep_phrases = [p for p in jj.keep_phrases if in_transcript(p, t)]

    kept_flags = []
    for f in jj.red_flags:
        ok = in_transcript(f.evidence, t)
        ref = f.conflicts_with
        if ok and ref is not None:
            if ref.source == "application":
                ok = ref.ref in profile_keys
            elif ref.source == "earlier_answer":
                ok = ref.ref.isdigit() and int(ref.ref) in earlier_positions
            else:
                ok = ref.ref in fact_keys
        if ok:
            kept_flags.append(f)
        else:
            out.review_reasons.append("red_flag_without_valid_evidence_dropped")
    jj.red_flags = kept_flags

    # Rule 13: "what a strong answer would cover" are short pointers, not a script to memorise.
    for s in jj.should_cover:
        if len(s.split()) > 25 or (FIRST_PERSON.search(s) and len(s.split()) > 8):
            out.problems.append("should_cover must be short pointers, not a scripted answer in the student's voice")
            break
    if FIRST_PERSON.search(jj.feedback) and len(re.findall(r'"[^"]{60,}"', jj.feedback)) > 0:
        out.problems.append("feedback must not contain a scripted answer")

    texts = [
        jj.feedback,
        *jj.strengths,
        *jj.weaknesses,
        *jj.should_cover,
        *(c.reason for c in jj.criteria),
        *(f.explanation for f in jj.red_flags),
        *jj.unverifiable_claims,
    ]
    if any(OUTCOME.search(x) for x in texts):
        out.problems.append("must not predict or guarantee an outcome (admission, CAS, visa, passing)")
    if any(PROTECTED.search(x) for x in texts):
        out.problems.append(
            "must not mention accent, appearance, ethnicity, skin tone, gender, religion or nationality"
        )

    if jj.confidence == "low":
        out.review_reasons.append("model_low_confidence")
    return out


def check_follow_up(d: FollowUpDecision) -> list[str]:
    problems: list[str] = []
    if d.needs_follow_up:
        q = (d.question or "").strip()
        if not q.endswith("?") or len(q.split()) > 35 or len(q.split()) < 3:
            problems.append("follow-up must be one short question ending with '?'")
        if OUTCOME.search(q) or PROTECTED.search(q):
            problems.append("follow-up breaks a guardrail")
    return problems
