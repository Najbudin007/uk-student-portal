"""
Integration test of the session pipeline against a real, migrated and seeded core database, connecting as the
`ai_service` role (so the grants of rule 1 are exercised). Transcription and the model are faked.

Skipped unless both URLs are set, e.g.:
  AI_IT_ADMIN_URL=postgresql://postgres:…@127.0.0.1:55433/interviewready_test
  AI_IT_DATABASE_URL=postgresql://ai_service:…@127.0.0.1:55433/interviewready_test
Seed first: (cd ../core-api && DB_DATABASE=interviewready_test php artisan migrate:fresh --drop-types --seed --force)
"""

import json
import os
import secrets
from collections.abc import Iterator
from typing import Any

import psycopg
import pytest
from pydantic import SecretStr

from app import pipeline, ulid
from app.config import Settings
from app.evaluation import engine
from app.transcription import Transcript

ADMIN = os.environ.get("AI_IT_ADMIN_URL")
AI = os.environ.get("AI_IT_DATABASE_URL")
pytestmark = pytest.mark.skipif(not (ADMIN and AI), reason="integration database not configured")

ANSWERS = [
    "I chose this course because I worked as a junior analyst at Nabil Bank for two years and want to build risk models.",
    "My first year tuition is 17,500 pounds. I paid a 5,000 pound deposit and my father will pay the rest from his shop income.",
    "After the course I will go back to Kathmandu and apply for data analyst roles in banking, where my experience counts.",
]


@pytest.fixture
def seeded() -> Iterator[dict[str, Any]]:
    assert ADMIN
    with psycopg.connect(ADMIN, autocommit=True) as c:
        uid = c.execute(
            """INSERT INTO users (public_id, type, phone_e164, phone_verified_at, first_name, last_name, status, terms_accepted_at, privacy_version)
               VALUES (%s, 'student', %s, now(), 'Asha', 'Gurung', 'active', now(), '2026-11') RETURNING id""",
            (ulid.new(), "+97798" + str(secrets.randbelow(10**8)).zfill(8)),
        ).fetchone()[0]  # type: ignore[index]
        pid = c.execute(
            """INSERT INTO application_profiles (public_id, user_id, study_level, university_name, course_name, city, intake_year, intake_month,
                 currency, tuition_minor, funding_source, sponsor_relation, previous_qualification, previous_institution, completed_year,
                 career_goal, previous_refusals, family_in_uk, plans_dependants)
               VALUES (%s, %s, 'postgraduate', 'University of Lincoln', 'MSc Data Science', 'Lincoln', 2027, 9, 'GBP', 1750000, 'family',
                 'father', 'BSc CSIT', 'Tribhuvan University', 2025, 'Data analyst in Kathmandu', false, false, false) RETURNING id""",
            (ulid.new(), uid),
        ).fetchone()[0]  # type: ignore[index]
        t = c.execute("SELECT id, interview_type_id FROM interview_templates WHERE key = 'demo-ukvi'").fetchone()
        assert t, "seed the database first (see module docstring)"
        profile = {
            "tuition_minor": 1750000,
            "currency": "GBP",
            "sponsor_relation": "father",
            "course_name": "MSc Data Science",
        }
        sid = c.execute(
            """INSERT INTO interview_sessions (public_id, user_id, application_profile_id, interview_type_id, template_id, template_snapshot,
                 context_snapshot, format, mode, status, seed, first_question_shown_at, ended_at, end_reason)
               VALUES (%s, %s, %s, %s, %s, %s, %s, 'live', 'real_conditions', 'evaluating', 'it', now(), now(), 'completed') RETURNING id""",
            (
                ulid.new(),
                uid,
                pid,
                t[1],
                t[0],
                json.dumps({"purpose": "demo", "answer_seconds": 180, "max_follow_ups": 1}),
                json.dumps({"profile": profile, "verified_facts": {"facts": [], "university": None}}),
            ),
        ).fetchone()[0]  # type: ignore[index]
        topic = c.execute("SELECT id FROM interview_topics WHERE code = 'why_course'").fetchone()[0]  # type: ignore[index]
        q = c.execute("SELECT id, current_version_id FROM interview_questions LIMIT 1").fetchone()
        assert q
        answers = []
        for pos, _ in enumerate(ANSWERS, start=1):
            sq = c.execute(
                """INSERT INTO interview_session_questions (session_id, position, question_id, question_version_id, topic_id, text_shown)
                   VALUES (%s, %s, %s, %s, %s, %s) RETURNING id""",
                (sid, pos, q[0], q[1], topic, f"Question {pos}?"),
            ).fetchone()[0]  # type: ignore[index]
            aid = c.execute(
                """INSERT INTO interview_answers (public_id, session_question_id, is_submitted, duration_ms, recording_status, recording_key,
                     recording_mime, uploaded_at, recording_expires_at)
                   VALUES (%s, %s, true, 40000, 'uploaded', %s, 'video/webm', now(), now() + interval '90 days') RETURNING id""",
                (ulid.new(), sq, f"recordings/it/{pos}.webm"),
            ).fetchone()[0]  # type: ignore[index]
            answers.append(aid)
    try:
        yield {"session": sid, "answers": answers}
    finally:
        with psycopg.connect(ADMIN, autocommit=True) as c:
            c.execute("DELETE FROM ai_usage_logs WHERE session_id = %s", (sid,))
            c.execute("DELETE FROM interview_sessions WHERE id = %s", (sid,))
            c.execute("DELETE FROM application_profiles WHERE id = %s", (pid,))
            c.execute("DELETE FROM users WHERE id = %s", (uid,))


async def test_pipeline_writes_only_ai_tables_and_scores_in_code(
    seeded: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    import tests.test_evaluation as te

    texts = dict(zip(seeded["answers"], ANSWERS, strict=True))

    async def fake_transcribe(settings: Settings, url: str, mime: str) -> Transcript:
        aid = int(url.rsplit("/", 1)[1])
        return Transcript(
            texts[aid], 0.95, False, len(texts[aid].split()), 0, 40.0, [], "deepgram", "nova-3", "dg-test"
        )

    def judgement_for(text: str) -> dict[str, Any]:
        quote = " ".join(text.split()[2:9])
        j = te.judgement()
        for c in j["criteria"]:
            c["evidence"] = [quote]
        j["keep_phrases"] = []
        return j

    async def fake_structured(
        settings: Settings,
        *,
        system: str,
        messages: list[dict[str, str]],
        schema: Any,
        effort: str,
        max_tokens: int = 0,
    ) -> Any:
        body = json.loads(messages[0]["content"].split("\n\n", 1)[1])
        raw = json.dumps(judgement_for(body["this_answer"]["transcript"]))
        return te.LLMResult(
            parsed=schema.model_validate_json(raw),
            model="claude-opus-5-5",
            input_tokens=1,
            output_tokens=1,
            latency_ms=1,
            request_id=None,
            raw=raw,
        )

    monkeypatch.setattr(pipeline, "transcribe", fake_transcribe)
    monkeypatch.setattr(engine, "structured", fake_structured)
    settings = Settings(database_url=SecretStr(AI or ""))

    refs = [
        {"answer_id": a, "url": f"http://core.test/rec/{a}", "mime": "video/webm", "duration_ms": 40000}
        for a in seeded["answers"]
    ]
    first = await pipeline.transcribe_answers(settings, seeded["session"], refs)
    assert [r["status"] for r in first] == ["done"] * 3
    assert [r["status"] for r in await pipeline.transcribe_answers(settings, seeded["session"], refs)] == [
        "skipped"
    ] * 3

    result = await pipeline.evaluate_session(settings, seeded["session"])
    assert result["status"] == "completed"
    again = await pipeline.evaluate_session(settings, seeded["session"])  # idempotent
    assert again["evaluation_id"] == result["evaluation_id"]

    assert ADMIN
    with psycopg.connect(ADMIN) as c:
        e = c.execute(
            "SELECT overall_score, readiness, rubric_code, rubric_version, scoring_snapshot, model, prompt_version, is_current "
            "FROM interview_evaluations WHERE session_id = %s",
            (seeded["session"],),
        ).fetchone()
        assert e is not None and e[7] is True and e[2] == "uk_credibility" and e[5] == "claude-opus-5-5" and e[6]
        assert e[4]["weights"]["consistency"] == 0.2 and e[0] == result["overall_score"]
        n = c.execute(
            "SELECT count(*) FROM interview_answer_feedback f JOIN interview_evaluations e ON e.id = f.evaluation_id "
            "WHERE e.session_id = %s",
            (seeded["session"],),
        ).fetchone()
        assert n == (3,)
