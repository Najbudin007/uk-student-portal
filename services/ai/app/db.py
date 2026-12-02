"""
Database access as the `ai_service` role (rule 1, docs/spec/13 §3): reads core interview data, writes ONLY
interview_answer_transcripts, interview_evaluations, interview_answer_feedback and ai_usage_logs. The grants make any
other write fail, so this module could not change sessions, users or credits even by mistake.
"""

import json
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import psycopg
from psycopg.rows import dict_row

from app import ulid
from app.config import Settings


@asynccontextmanager
async def connect(settings: Settings) -> AsyncIterator[psycopg.AsyncConnection[dict[str, Any]]]:
    async with await psycopg.AsyncConnection.connect(
        settings.database_url.get_secret_value(), row_factory=dict_row
    ) as conn:
        await conn.execute("SET TIME ZONE 'UTC'")
        yield conn


async def session(conn: psycopg.AsyncConnection[dict[str, Any]], session_id: int) -> dict[str, Any] | None:
    cur = await conn.execute(
        """SELECT s.id, s.user_id, s.public_id, s.format, s.interview_type_id, s.template_snapshot, s.context_snapshot, it.code AS interview_type
           FROM interview_sessions s JOIN interview_types it ON it.id = s.interview_type_id
           WHERE s.id = %s AND s.deleted_at IS NULL""",
        (session_id,),
    )
    return await cur.fetchone()


async def rubric(conn: psycopg.AsyncConnection[dict[str, Any]], rubric_id: int | None = None) -> dict[str, Any]:
    """The rubric the session's pattern names (docs/spec/15), or the active default for older sessions."""
    if rubric_id:
        cur = await conn.execute(
            "SELECT id, code, version, criteria FROM evaluation_rubrics WHERE id = %s", (rubric_id,)
        )
        found = await cur.fetchone()
        if found:
            return found
    cur = await conn.execute(
        "SELECT id, code, version, criteria FROM evaluation_rubrics WHERE code = 'uk_credibility' AND is_active"
    )
    row = await cur.fetchone()
    if not row:
        raise RuntimeError("no active rubric")
    return row


async def session_rows(conn: psycopg.AsyncConnection[dict[str, Any]], session_id: int) -> list[dict[str, Any]]:
    """Every question of the session with its graded answer (if any) and transcript (if any), in order."""
    cur = await conn.execute(
        """SELECT sq.id AS sqid, sq.position, sq.text_shown, sq.is_follow_up, sq.question_id, t.code AS topic, t.label AS topic_label,
                  v.what_assessors_look_for, a.id AS answer_id, a.duration_ms, a.recording_status, a.transcript_flagged_at,
                  tr.text AS transcript, tr.confidence AS transcript_confidence, tr.low_confidence, tr.filler_count,
                  tr.provider AS transcript_provider, tr.model AS transcript_model
           FROM interview_session_questions sq
           JOIN interview_topics t ON t.id = sq.topic_id
           LEFT JOIN interview_question_versions v ON v.id = sq.question_version_id
           LEFT JOIN interview_answers a ON a.session_question_id = sq.id AND a.is_submitted
           LEFT JOIN interview_answer_transcripts tr ON tr.answer_id = a.id
           WHERE sq.session_id = %s ORDER BY sq.position""",
        (session_id,),
    )
    return await cur.fetchall()


async def has_transcript(conn: psycopg.AsyncConnection[dict[str, Any]], answer_id: int) -> bool:
    cur = await conn.execute("SELECT 1 FROM interview_answer_transcripts WHERE answer_id = %s", (answer_id,))
    return await cur.fetchone() is not None


async def answer_in_session(conn: psycopg.AsyncConnection[dict[str, Any]], session_id: int, answer_id: int) -> bool:
    cur = await conn.execute(
        """SELECT 1 FROM interview_answers a JOIN interview_session_questions sq ON sq.id = a.session_question_id
           WHERE a.id = %s AND sq.session_id = %s""",
        (answer_id, session_id),
    )
    return await cur.fetchone() is not None


async def insert_transcript(
    conn: psycopg.AsyncConnection[dict[str, Any]], answer_id: int, t: Any, duration_ms: int
) -> None:
    wpm = round(t.word_count / (duration_ms / 60000), 2) if duration_ms >= 5000 else None
    await conn.execute(
        """INSERT INTO interview_answer_transcripts (answer_id, provider, model, language, text, confidence, low_confidence, word_count,
               words_per_minute, filler_count, segments, audio_seconds, request_id)
           VALUES (%s, %s, %s, 'en', %s, %s, %s, %s, %s, %s, %s, %s, %s) ON CONFLICT (answer_id) DO NOTHING""",
        (
            answer_id,
            t.provider,
            t.model,
            t.text,
            t.confidence,
            t.low_confidence,
            t.word_count,
            wpm,
            t.filler_count,
            json.dumps(t.segments),
            t.audio_seconds,
            t.request_id,
        ),
    )


async def usage(
    conn: psycopg.AsyncConnection[dict[str, Any]],
    *,
    user_id: int | None,
    session_id: int | None,
    feature: str,
    model: str,
    input_tokens: int = 0,
    output_tokens: int = 0,
    audio_seconds: float | None = None,
    latency_ms: int | None = None,
    status: str = "ok",
    request_id: str | None = None,
) -> None:
    await conn.execute(
        """INSERT INTO ai_usage_logs (user_id, session_id, feature, model, input_tokens, output_tokens, audio_seconds, latency_ms, status, request_id)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
        (
            user_id,
            session_id,
            feature,
            model[:64],
            input_tokens,
            output_tokens,
            audio_seconds,
            latency_ms,
            status[:16],
            request_id,
        ),
    )


async def current_evaluation(conn: psycopg.AsyncConnection[dict[str, Any]], session_id: int) -> dict[str, Any] | None:
    cur = await conn.execute("SELECT * FROM interview_evaluations WHERE session_id = %s AND is_current", (session_id,))
    return await cur.fetchone()


async def open_evaluation(
    conn: psycopg.AsyncConnection[dict[str, Any]],
    session_id: int,
    rubric_row: dict[str, Any],
    model: str,
    prompt_version: str,
) -> dict[str, Any]:
    """Resume the latest unfinished evaluation of this session, or start a new one."""
    cur = await conn.execute(
        """SELECT * FROM interview_evaluations WHERE session_id = %s AND NOT is_current AND status IN ('queued','running','failed')
           ORDER BY id DESC LIMIT 1""",
        (session_id,),
    )
    row = await cur.fetchone()
    if row and row["rubric_id"] == rubric_row["id"] and row["prompt_version"] == prompt_version:
        cur = await conn.execute(
            """UPDATE interview_evaluations SET status = 'running', attempt = LEAST(attempt + 1, 5), started_at = now(), error_code = NULL
               WHERE id = %s RETURNING *""",
            (row["id"],),
        )
        res = await cur.fetchone()
        assert res is not None
        return res
    cur = await conn.execute(
        """INSERT INTO interview_evaluations (public_id, session_id, rubric_id, engine, model, prompt_version, status, started_at,
               rubric_code, rubric_version)
           VALUES (%s, %s, %s, 'ai', %s, %s, 'running', now(), %s, %s) RETURNING *""",
        (ulid.new(), session_id, rubric_row["id"], model, prompt_version, rubric_row["code"], rubric_row["version"]),
    )
    res = await cur.fetchone()
    assert res is not None
    return res


async def feedback_rows(conn: psycopg.AsyncConnection[dict[str, Any]], evaluation_id: int) -> list[dict[str, Any]]:
    cur = await conn.execute("SELECT * FROM interview_answer_feedback WHERE evaluation_id = %s", (evaluation_id,))
    return await cur.fetchall()


async def insert_feedback(conn: psycopg.AsyncConnection[dict[str, Any]], evaluation_id: int, sqid: int, o: Any) -> None:
    await conn.execute(
        """INSERT INTO interview_answer_feedback (evaluation_id, session_question_id, score, verdict, feedback, should_cover, keep_phrases,
               criteria_scores, strengths, weaknesses, red_flags, unverifiable_claims, confidence, needs_review, review_reasons, model,
               prompt_version, llm_attempts)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
           ON CONFLICT (evaluation_id, session_question_id) DO NOTHING""",
        (
            evaluation_id,
            sqid,
            o.score,
            o.verdict,
            o.feedback,
            json.dumps(o.should_cover),
            json.dumps(o.keep_phrases),
            json.dumps(o.criteria),
            json.dumps(o.strengths),
            json.dumps(o.weaknesses),
            json.dumps(o.red_flags),
            json.dumps(o.unverifiable_claims),
            o.confidence,
            o.needs_review,
            o.review_reasons,
            o.model,
            o.prompt_version,
            o.llm_attempts,
        ),
    )


async def fail_evaluation(conn: psycopg.AsyncConnection[dict[str, Any]], evaluation_id: int, code: str) -> None:
    await conn.execute(
        "UPDATE interview_evaluations SET status = 'failed', error_code = %s WHERE id = %s", (code[:64], evaluation_id)
    )


async def complete_evaluation(
    conn: psycopg.AsyncConnection[dict[str, Any]], evaluation_id: int, session_id: int, fields: dict[str, Any]
) -> None:
    async with conn.transaction():
        await conn.execute(
            "UPDATE interview_evaluations SET is_current = false WHERE session_id = %s AND is_current", (session_id,)
        )
        await conn.execute(
            """UPDATE interview_evaluations SET status = 'completed', is_current = true, completed_at = now(), overall_score = %s,
                   readiness = %s, criteria_scores = %s, strengths = %s, improvements = %s, red_flags = %s, prep_plan = %s,
                   recommended_question_ids = %s, confidence = %s, needs_review = %s, review_reasons = %s, scoring_snapshot = %s,
                   summary = %s, transcription_provider = %s, transcription_model = %s, model = %s
               WHERE id = %s""",
            (
                fields["overall"],
                fields["readiness"],
                json.dumps(fields["criteria"]),
                json.dumps(fields["strengths"]),
                json.dumps(fields["improvements"]),
                json.dumps(fields["red_flags"]),
                json.dumps(fields["prep_plan"]),
                fields["recommended"],
                fields["confidence"],
                fields["needs_review"],
                fields["review_reasons"],
                json.dumps(fields["snapshot"]),
                fields["summary"],
                fields["transcription_provider"],
                fields["transcription_model"],
                fields["model"],
                evaluation_id,
            ),
        )


async def recommended_questions(
    conn: psycopg.AsyncConnection[dict[str, Any]],
    interview_type_id: int,
    topics: list[str],
    exclude: list[int],
    limit: int = 5,
) -> list[int]:
    if not topics:
        return []
    cur = await conn.execute(
        """SELECT q.id FROM interview_questions q JOIN interview_topics t ON t.id = q.topic_id
           JOIN interview_question_types qt ON qt.question_id = q.id AND qt.interview_type_id = %s
           WHERE q.status = 'approved' AND q.deleted_at IS NULL AND t.code = ANY(%s) AND NOT (q.id = ANY(%s))
           ORDER BY array_position(%s::text[], t.code), q.id LIMIT %s""",
        (interview_type_id, topics, exclude or [0], topics, limit),
    )
    return [r["id"] for r in await cur.fetchall()]
