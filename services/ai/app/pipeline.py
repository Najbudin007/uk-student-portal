"""
Session-level orchestration (docs/spec/13 §2.1): transcribe -> evaluate each answer separately -> score in code ->
compose the report fields from validated results only. Every step is idempotent so core-api can retry the job.
"""

import asyncio
import json
import logging
from collections import Counter
from typing import Any

from app import db
from app.config import Settings
from app.evaluation import scoring
from app.evaluation.engine import AnswerInput, AnswerOutcome, EvaluationFailed, evaluate_answer
from app.evaluation.prompt import FOLLOW_UP_SYSTEM, follow_up_user_message, retry_note
from app.evaluation.schema import FOLLOW_UP_PROMPT_VERSION, PROMPT_VERSION, FollowUpDecision
from app.evaluation.validate import check_follow_up
from app.llm import LLMError, SchemaError, structured
from app.transcription import TranscriptionError, transcribe

log = logging.getLogger("ai.pipeline")


def _json(v: Any) -> Any:
    return json.loads(v) if isinstance(v, str) else v


# ---------------------------------------------------------------- transcription


async def transcribe_answers(
    settings: Settings, session_id: int, answers: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    sem = asyncio.Semaphore(4)
    async with db.connect(settings) as conn:
        s = await db.session(conn, session_id)
        if not s:
            raise LookupError("session not found")

    async def one(a: dict[str, Any]) -> dict[str, Any]:
        async with sem, db.connect(settings) as conn:
            if not await db.answer_in_session(conn, session_id, a["answer_id"]):
                return {"answer_id": a["answer_id"], "status": "failed", "error": "answer is not part of this session"}
            if await db.has_transcript(conn, a["answer_id"]):
                return {"answer_id": a["answer_id"], "status": "skipped"}
            try:
                t = await transcribe(settings, a["url"], a["mime"])
            except (TranscriptionError, OSError, TimeoutError) as e:
                await db.usage(
                    conn,
                    user_id=s["user_id"],
                    session_id=session_id,
                    feature="transcription",
                    model=settings.deepgram_model,
                    status="error",
                )
                await conn.commit()
                return {"answer_id": a["answer_id"], "status": "failed", "error": str(e)[:200]}
            await db.insert_transcript(conn, a["answer_id"], t, int(a.get("duration_ms") or 0))
            await db.usage(
                conn,
                user_id=s["user_id"],
                session_id=session_id,
                feature="transcription",
                model=t.model,
                audio_seconds=t.audio_seconds,
                request_id=t.request_id,
            )
            await conn.commit()
            return {
                "answer_id": a["answer_id"],
                "status": "done",
                "confidence": t.confidence,
                "low_confidence": t.low_confidence,
            }

    return list(await asyncio.gather(*(one(a) for a in answers)))


# ---------------------------------------------------------------- evaluation


def _inputs(s: dict[str, Any], rows: list[dict[str, Any]]) -> list[tuple[dict[str, Any], AnswerInput]]:
    template = _json(s["template_snapshot"]) or {}
    context = _json(s["context_snapshot"]) or {}
    graded = [r for r in rows if r["answer_id"] and r["transcript"] is not None]
    out = []
    for r in graded:
        earlier = [
            {"position": e["position"], "question": e["text_shown"], "transcript": e["transcript"]}
            for e in graded
            if e["position"] < r["position"]
        ]
        out.append(
            (
                r,
                AnswerInput(
                    interview_type=s["interview_type"],
                    topic=r["topic_label"],
                    question=r["text_shown"],
                    assessor_guidance=r["what_assessors_look_for"],
                    profile=context.get("profile", {}),
                    verified_facts=context.get("verified_facts", {"facts": [], "university": None}),
                    earlier=earlier,
                    transcript=r["transcript"],
                    transcript_confidence=float(r["transcript_confidence"])
                    if r["transcript_confidence"] is not None
                    else None,
                    low_transcript_confidence=bool(r["low_confidence"]),
                    duration_ms=int(r["duration_ms"] or 0),
                    limit_seconds=int(template.get("answer_seconds", 120)),
                    filler_count=r["filler_count"],
                ),
            )
        )
    return out


async def evaluate_session(settings: Settings, session_id: int) -> dict[str, Any]:
    async with db.connect(settings) as conn:
        s = await db.session(conn, session_id)
        if not s:
            raise LookupError("session not found")
        done = await db.current_evaluation(conn, session_id)
        if done:
            return {
                "evaluation_id": done["id"],
                "status": "completed",
                "overall_score": done["overall_score"],
                "readiness": done["readiness"],
                "needs_review": done["needs_review"],
            }
        rubric = await db.rubric(conn, (_json(s["template_snapshot"]) or {}).get("rubric_id"))
        rows = await db.session_rows(conn, session_id)
        evaluation = await db.open_evaluation(conn, session_id, rubric, settings.evaluator_model, PROMPT_VERSION)
        existing = {f["session_question_id"] for f in await db.feedback_rows(conn, evaluation["id"])}
        await conn.commit()

    criteria = _json(rubric["criteria"])
    weights = {c["key"]: float(c["weight"]) for c in criteria}
    todo = [(r, a) for r, a in _inputs(s, rows) if r["sqid"] not in existing]
    if not _inputs(s, rows):
        async with db.connect(settings) as conn:
            await db.fail_evaluation(conn, evaluation["id"], "no_transcribed_answers")
            await conn.commit()
        return {"evaluation_id": evaluation["id"], "status": "failed", "error": "no transcribed answers to evaluate"}

    sem = asyncio.Semaphore(max(1, settings.answer_concurrency))
    errors: list[str] = []

    async def one(r: dict[str, Any], a: AnswerInput) -> None:
        async with sem:
            try:
                o = await evaluate_answer(settings, a, weights)
            except (EvaluationFailed, LLMError) as e:
                errors.append(f"q{r['position']}: {e}")
                async with db.connect(settings) as conn:
                    await db.usage(
                        conn,
                        user_id=s["user_id"],
                        session_id=session_id,
                        feature="answer_evaluation",
                        model=settings.evaluator_model,
                        status="error",
                    )
                    await conn.commit()
                return
            async with db.connect(settings) as conn:
                await db.insert_feedback(conn, evaluation["id"], r["sqid"], o)
                for u in o.usage:
                    await db.usage(
                        conn,
                        user_id=s["user_id"],
                        session_id=session_id,
                        feature="answer_evaluation",
                        model=u.model,
                        input_tokens=u.input_tokens,
                        output_tokens=u.output_tokens,
                        latency_ms=u.latency_ms,
                        request_id=u.request_id,
                    )
                await conn.commit()

    await asyncio.gather(*(one(r, a) for r, a in todo))
    if errors:
        async with db.connect(settings) as conn:
            await db.fail_evaluation(conn, evaluation["id"], "answer_evaluation_failed")
            await conn.commit()
        log.warning("evaluation incomplete", extra={"session_id": session_id, "errors": errors})
        return {"evaluation_id": evaluation["id"], "status": "failed", "error": "; ".join(errors)[:300]}

    async with db.connect(settings) as conn:
        fields = await _finalise(conn, s, rows, criteria, evaluation["id"])
        await db.complete_evaluation(conn, evaluation["id"], session_id, fields)
        await conn.commit()
    return {
        "evaluation_id": evaluation["id"],
        "status": "completed",
        "overall_score": fields["overall"],
        "readiness": fields["readiness"],
        "needs_review": fields["needs_review"],
        "review_reasons": fields["review_reasons"],
    }


async def _finalise(
    conn: Any, s: dict[str, Any], rows: list[dict[str, Any]], criteria: list[dict[str, Any]], evaluation_id: int
) -> dict[str, Any]:
    """Everything here is computed from validated per-answer rows. No model call."""
    feedback = {f["session_question_id"]: f for f in await db.feedback_rows(conn, evaluation_id)}
    by_sq = {r["sqid"]: r for r in rows}
    answers = []
    flags: list[dict[str, Any]] = []
    reasons: Counter[str] = Counter()
    confidences = []
    for sqid, f in feedback.items():
        cs = _json(f["criteria_scores"])
        answers.append({c["key"]: c["score"] for c in cs})
        for fl in _json(f["red_flags"]):
            flags.append({**fl, "session_question_id": sqid, "text": fl.get("explanation")})
        for rr in f["review_reasons"] or []:
            reasons[rr] += 1
        if f["confidence"] is not None:
            confidences.append(float(f["confidence"]))
    for r in rows:
        if r["transcript_flagged_at"]:
            reasons["student_flagged_transcript"] += 1
    expected = sum(1 for r in rows if not r["is_follow_up"])
    answered = sum(1 for r in rows if not r["is_follow_up"] and r["answer_id"])
    skipped = [r["position"] for r in rows if r["answer_id"] and r["transcript"] is None]
    if skipped:
        reasons["answers_without_recording"] += 1
    result = scoring.session_score(
        answers,
        criteria,
        has_high_red_flag=any(f["severity"] == "high" for f in flags),
        answered=answered,
        expected=expected,
    )

    for c in result.criteria:
        c["reason"] = _criterion_reason(c, feedback)

    # Strengths from the best answers, improvements from the weakest, each tied to a question number.
    ranked = sorted(feedback.items(), key=lambda kv: kv[1]["score"], reverse=True)
    strengths = _unique(
        [f"{s_} (question {by_sq[sq]['position']})" for sq, f in ranked for s_ in _json(f["strengths"])]
    )[:4]
    improvements = _unique(
        [f"{w} (question {by_sq[sq]['position']})" for sq, f in reversed(ranked) for w in _json(f["weaknesses"])]
    )[:4]

    scored = [c for c in result.criteria if c["score"] is not None]
    weakest = sorted(scored, key=lambda c: c["score"])[:2]
    weak_topics = _unique(
        [
            by_sq[sq]["topic"]
            for sq, f in sorted(feedback.items(), key=lambda kv: kv[1]["score"])
            if f["score"] < scoring.BANDS["ready"]
        ]
    )[:3]
    prep = []
    for sq, f in sorted(feedback.items(), key=lambda kv: kv[1]["score"])[:3]:
        if f["score"] >= scoring.BANDS["ready"]:
            continue
        for item in _json(f["should_cover"])[:2]:
            prep.append(f"{by_sq[sq]['topic_label']}: {item}")
    exclude = [r["question_id"] for r in rows if r["question_id"]]
    recommended = await db.recommended_questions(conn, s["interview_type_id"], weak_topics, exclude)

    best = max(scored, key=lambda c: c["score"]) if scored else None
    summary = (
        f"You answered {answered} of {expected} questions. "
        + (f"Your strongest area was {best['label'].lower()} ({best['score']}). " if best else "")
        + (f"Work on {weakest[0]['label'].lower()} first ({weakest[0]['score']})." if weakest else "")
        + (f" {len(flags)} answer{'s' if len(flags) != 1 else ''} raised a red flag to fix." if flags else "")
    )
    providers = {r["transcript_provider"] for r in rows if r["transcript_provider"]}
    models = {r["transcript_model"] for r in rows if r["transcript_model"]}
    llm_models = {f["model"] for f in feedback.values() if f["model"]}
    confidence = round(min(confidences), 3) if confidences else None
    review_reasons = sorted(reasons)
    if result.caps:
        result.snapshot["caps_applied"] = result.caps
    return {
        "overall": result.overall,
        "readiness": result.readiness,
        "criteria": result.criteria,
        "strengths": strengths,
        "improvements": improvements,
        "red_flags": flags,
        "prep_plan": _unique(prep)[:6],
        "recommended": recommended,
        "confidence": confidence,
        "needs_review": bool(review_reasons) or any(f["needs_review"] for f in feedback.values()),
        "review_reasons": review_reasons,
        "snapshot": result.snapshot | {"answers_without_recording": skipped},
        "summary": summary,
        "transcription_provider": ",".join(sorted(providers)) or None,
        "transcription_model": ",".join(sorted(models)) or None,
        "model": ",".join(sorted(llm_models)) or None,
    }


def _criterion_reason(c: dict[str, Any], feedback: dict[int, dict[str, Any]]) -> str:
    """One line per criterion, from the reason the model gave on the lowest-scoring answer for it."""
    worst = None
    for f in feedback.values():
        for x in _json(f["criteria_scores"]):
            if x["key"] == c["key"] and x["score"] is not None and (worst is None or x["score"] < worst["score"]):
                worst = x
    if c["score"] is None:
        return "Not scored in this interview."
    return str(worst["reason"]) if worst else ""


def _unique(xs: list[str]) -> list[str]:
    seen: set[str] = set()
    out = []
    for x in xs:
        k = x.lower().strip()
        if k not in seen:
            seen.add(k)
            out.append(x)
    return out


# ---------------------------------------------------------------- live follow-up


async def turn(settings: Settings, session_id: int, sqid: int, answer: dict[str, Any]) -> dict[str, Any]:
    """Live formats: transcribe this answer now, then decide on a follow-up. No follow-up is always a safe outcome."""
    result = (await transcribe_answers(settings, session_id, [answer]))[0]
    if result["status"] == "failed":
        return {"follow_up": None, "reason": "transcription_failed"}
    async with db.connect(settings) as conn:
        s = await db.session(conn, session_id)
        rows = await db.session_rows(conn, session_id)
    assert s is not None
    template = _json(s["template_snapshot"]) or {}
    left = int(template.get("max_follow_ups", 0)) - sum(1 for r in rows if r["is_follow_up"])
    row = next((r for r in rows if r["sqid"] == sqid), None)
    if left <= 0 or not row or not row["transcript"] or row["low_confidence"]:
        return {"follow_up": None, "reason": "not_needed"}
    earlier = [
        {"position": r["position"], "question": r["text_shown"], "transcript": r["transcript"]}
        for r in rows
        if r["transcript"] and r["position"] < row["position"]
    ]
    messages = [
        {
            "role": "user",
            "content": follow_up_user_message(
                interview_type=s["interview_type"],
                question=row["text_shown"],
                transcript=row["transcript"],
                profile=(_json(s["context_snapshot"]) or {}).get("profile", {}),
                earlier=earlier,
                follow_ups_left=left,
                interviewer=template.get("interviewer") or {},
                style=str(template.get("interaction_style") or "ai_live"),
            ),
        }
    ]
    for _ in range(2):
        try:
            r = await structured(
                settings,
                system=FOLLOW_UP_SYSTEM,
                messages=messages,
                schema=FollowUpDecision,
                effort=settings.follow_up_effort,
                max_tokens=4000,
            )
        except SchemaError as e:
            messages += [
                {"role": "assistant", "content": e.raw or "{}"},
                {"role": "user", "content": retry_note([str(e)])},
            ]
            continue
        except LLMError:
            return {"follow_up": None, "reason": "model_unavailable"}
        assert isinstance(r.parsed, FollowUpDecision)
        problems = check_follow_up(r.parsed)
        async with db.connect(settings) as conn:
            await db.usage(
                conn,
                user_id=s["user_id"],
                session_id=session_id,
                feature="follow_up",
                model=r.model,
                input_tokens=r.input_tokens,
                output_tokens=r.output_tokens,
                latency_ms=r.latency_ms,
                request_id=r.request_id,
            )
            await conn.commit()
        if problems:
            messages += [{"role": "assistant", "content": r.raw}, {"role": "user", "content": retry_note(problems)}]
            continue
        q = r.parsed.question if r.parsed.needs_follow_up else None
        return {"follow_up": q, "reason": r.parsed.reason, "prompt_version": FOLLOW_UP_PROMPT_VERSION}
    return {"follow_up": None, "reason": "no_valid_follow_up"}


# ---------------------------------------------------------------- stateless (calibration)


async def evaluate_item(settings: Settings, item: dict[str, Any]) -> dict[str, Any]:
    """One answer, nothing written to student tables. Same engine, same checks, same scoring as real sessions."""
    criteria = item["rubric"]["criteria"]
    weights = {c["key"]: float(c["weight"]) for c in criteria}
    earlier = [
        {"position": i + 1, "question": e["question"], "transcript": e["answer"]}
        for i, e in enumerate(item.get("earlier_answers", []))
    ]
    a = AnswerInput(
        interview_type=item["interview_type"],
        topic=item["topic"],
        question=item["question"],
        assessor_guidance=item.get("assessor_guidance"),
        profile=item.get("profile", {}),
        verified_facts=item.get("verified_facts", {"facts": []}),
        earlier=earlier,
        transcript=item["answer_text"],
        transcript_confidence=None,
        low_transcript_confidence=False,
        duration_ms=int(item["duration_ms"]),
        limit_seconds=int(item.get("answer_seconds_limit", 120)),
    )
    o: AnswerOutcome = await evaluate_answer(settings, a, weights)
    return {
        "score": o.score,
        "verdict": o.verdict,
        "criteria": o.criteria,
        "red_flags": o.red_flags,
        "feedback": o.feedback,
        "should_cover": o.should_cover,
        "keep_phrases": o.keep_phrases,
        "unverifiable_claims": o.unverifiable_claims,
        "confidence": o.confidence,
        "needs_review": o.needs_review,
        "review_reasons": o.review_reasons,
        "model": o.model,
        "prompt_version": o.prompt_version,
        "llm_attempts": o.llm_attempts,
        "rubric": {"code": item["rubric"]["code"], "version": item["rubric"]["version"]},
    }
