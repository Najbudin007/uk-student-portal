# 14 — Real interviews and the evaluation pipeline (Phases 2–6, built 2026-12-02)

Status: **Built on `feat/interview-mvp`, for review.** Implements the product owner's request of 2026-12-02: remove all mock data, make every screen real, and evaluate interviews with a reliable, evidence-based, multi-stage pipeline. Read with `12` (MVP) and `13` (architecture and schema).

## 1. Decisions taken on 2026-12-02

| # | Decision |
|---|---|
| D-14.1 | The Phase 2 prototype screens (universities, courses, compare, shortlist, consultancies, matches, IELTS, PTE, counsellors, bookings) and all their mock data are **deleted**, not hidden. The static sample report and "fill with example" (fictional universities) are gone too. |
| D-14.2 | **Speech-to-text: Deepgram Nova-3** (closes M-5 for now). Word-level confidence decides "low confidence". It sits behind `services/ai/app/transcription.py`, so the M-5 accuracy test (30 answers, WER ≤ 12%) can still swap it. |
| D-14.3 | **Evaluator: Claude Opus 5.5** (`AI_INTERVIEW_MODEL`), structured JSON output, server-side refusal fallback on. Model and prompt version are stored on every evaluation and every answer. |
| D-14.4 | **Payments: eSewa only** for now, with eSewa's public UAT merchant (`EPAYTEST`). Khalti is not built. Test credentials are refused when `APP_ENV=production`. |
| D-14.5 | **Evaluator provider is a setting** (2026-12-03): `AI_LLM_PROVIDER=anthropic` (Claude Opus 5.5, default) or `openai` (`AI_OPENAI_MODEL`, default `gpt-5.5`, Responses API, strict JSON schema, `store=false`). Both use the same prompts, schema, evidence checks, guardrails and code-computed scores; the model id actually used is stored on every evaluation. Before switching provider in production, rerun the calibration set (`14 §3`) on that provider. |

## 2. The pipeline

```
submit ─► queue job ProcessInterviewEvaluation (core-api, retryable, resumable)
           1. transcribe  ─► AI service: download (signed URL ≤ 5 min) ─► ffmpeg audio-only ─► Deepgram ─► interview_answer_transcripts
           2. evaluate    ─► AI service, per answer, in parallel (4):
                               model judgement (levels 1–5 + verbatim evidence) ─► strict schema ─► evidence + guardrail checks
                               ─► (retry once with the check results) ─► scores computed in code ─► interview_answer_feedback
                             then session score in code from the rubric weights ─► interview_evaluations (is_current)
           3. publish     ─► session evaluated; low-confidence results already flagged for staff review
failure after the last try ─► session failed, credit refunded once (credit_ledger session_refund), student and staff can re-run
```

| Requirement (2026-12-02) | Where |
|---|---|
| Background job after submit, asynchronous and retryable | `app/Jobs/ProcessInterviewEvaluation.php` (3 tries, 30 s / 120 s backoff; every stage skips work already done) |
| Extract audio, transcribe with the best cheap STT | `services/ai/app/transcription.py` (ffmpeg when installed; Deepgram Nova-3 with filler words and word confidence) |
| Transcript stored against the exact question | `interview_answer_transcripts.answer_id` → `interview_answers` → `interview_session_questions` (exact text shown, version id) |
| Each answer evaluated separately with a fixed rubric | `app/evaluation/engine.py`; rubric `uk_credibility` v2 from `evaluation_rubrics` |
| Evaluator gets the profile and verified facts | The session's `context_snapshot`: the declared application and `verified_facts` (only staff-verified destination facts, see §4.3) |
| Structured JSON: scores, evidence, strengths, weaknesses, suggestions | `app/evaluation/schema.py` (`AnswerJudgement`, extra fields forbidden) |
| Validated against a strict schema | Structured outputs (JSON schema) **and** Pydantic strict validation; failure → one retry with the error, then the answer fails |
| Final score calculated in the backend from approved weights | `app/evaluation/scoring.py`: fixed level → score anchors (1:10, 2:30, 3:55, 4:75, 5:95), criterion = mean over answers, overall = rubric-weighted mean. The model never produces a number used as a score |
| Report generated from validated results | `app/Interview/ReportBuilder.php` (core-api); summary, strengths, improvements and prep plan are composed in code from validated answer rows; no extra model call |
| Every score has evidence from the actual answer | Each criterion needs 1–3 quotes; each quote must appear in the transcript (normalised comparison). Invented quotes are dropped; a criterion left without evidence fails the evaluation. Red flags need a quote **and** a valid reference (an application field, an earlier answer's position, or a verified fact key) |
| Don't reward long answers | Delivery is **measured** from timing (`delivery.py`), with a cap for long answers; the prompt forbids length as a reason; golden-set padded pairs measure it (§3) |
| Don't invent university or course facts | Prompt rule + `unverifiable_claims` (listed, never penalised); only declared application and verified facts are given |
| No appearance, ethnicity or accent | Video never leaves storage except to the AI service, which extracts audio; prompt rule; guardrail rejects any mention of accent, pronunciation, appearance, ethnicity, skin, gender, religion or nationality |
| No CAS / visa predictions | Guardrail on outcome wording; report label "Practice assessment — not an official university or UKVI result" |
| Low transcription or evaluation confidence → review | Mean word confidence < 0.80 or > 15% unsure words → `low_confidence` (communication not scored, note shown); model confidence, guardrail retries and dropped evidence set `needs_review` with reasons |
| Rubric version and model version on every evaluation | `interview_evaluations.rubric_code/rubric_version/scoring_snapshot/model/prompt_version/transcription_*`; `interview_answer_feedback.model/prompt_version/llm_attempts` |
| Admins review and correct scores | `apps/admin` review queue → `POST /admin/sessions/{id}/review` (overall, per-criterion and per-answer overrides, mandatory reason, audit log). The AI original is never changed; the student sees "Reviewed by our team" |
| Transcripts, evaluations and recordings stored separately | Separate tables (transcripts and evaluations AI-owned, rule 1) and private object storage for recordings (key only in the DB) |
| Test dataset of counsellor-scored answers vs AI | `calibration_items` / `calibration_scores` / `calibration_runs`; admin Calibration screen; metrics in `app/Calibration/Metrics.php` against 12 §8.5 targets |

## 3. Calibration

- **Golden set** (`database/seeders/data/golden_set.json`, 16 items): strong, average and weak answers, bachelor's and master's, Pre-CAS and UKVI, with planted contradictions (tuition, sponsor, settlement, work intent, agent, course knowledge, unexplained gap, contradiction with an earlier answer) and two **padded copies** of strong answers. Expected values were written by us; they are not counsellor scores. 12 §8.5.1 asks for 40 sessions: **24 more are needed.**
- **Counsellor set:** staff add real, anonymised answers and score every criterion independently (without seeing the AI score).
- **Run** (admin → Calibration → Run): the AI service evaluates each item statelessly (nothing written to student tables). Metrics: MAE overall (target ≤ 10) and per criterion (≤ 15), band agreement, red-flag recall (≥ 0.9), strong answers rated "Needs work" (none), padded answers scoring > 3 points above their concise copy (none).
- **Not done yet:** no run has been made against the real model (no API keys on the build machine), and no counsellor has scored anything. Both are needed before launch (12 §8.5.3).

## 4. Interpretations and deviations from earlier spec text

| Spec | What was built | Why |
|---|---|---|
| 12 §8.4: if the AI is down, a deterministic local engine writes a "basic report" | **No basic report.** After the last retry the session is marked failed, the credit is refunded, and the student and staff can re-run it | The 2026-12-02 requirement "every score must have supporting evidence" can't be met by a report without the model. Showing no score is more honest than an unsupported one |
| 12 §8.4: prompts live in `ai_prompts` | Prompts are versioned in code (`PROMPT_VERSION`, `FOLLOW_UP_PROMPT_VERSION`), and the version is stored with every result | The AI service has read-only access to `ai_prompts`; moving prompts into the table needs an admin editor and golden-set gating (12 §8.5.6). Recommended next step |
| 13 §3: final score | Computed in the AI service, in **deterministic Python**, not by the model | `interview_evaluations` is AI-owned (rule 1); core-api must not write it |
| 12 §8.2 "Organisation and delivery" | Measured from timing, not judged by the model | Consistency, and no reward for length |
| (new) Readiness caps | A high-severity red flag, or unanswered questions, cap readiness at "Getting there". Stored in `scoring_snapshot.caps_applied` and explained on /how-we-evaluate | A product rule. **Please confirm** |
| 12 §6.2 rule 4 "up to the template's maximum" | Weak topics get one extra question; at most 2 extras per session; never in the free demo | The spec doesn't define the maximum. **Please confirm** |
| (new) Publishing templates | A template can be published only when every slot has enough approved questions | Stops the 4-question demo running with 3 questions |
| 12 §7.1: pre-flight upload speed test | Not built | Not needed for the demo; uploads retry with backoff and keep a browser copy |
| 12 §7.2: follow-up within 4 s (p95) | Live follow-ups wait for upload, transcription and a low-effort model call; expect roughly 5–10 s | Needs measuring with real keys; a streaming design would be needed to reach 4 s |
| Typed answers, browser speech recognition | Removed | Answers are graded only from server-side transcripts of the recording (12 §7.3, M-5) |
| 12 §5.1 "visitors can read the public sample report" | Removed (it was static mock data) | Could come back as a real evaluation of a golden-set session |
| Recording storage | `RECORDINGS_DISK=local` (private disk, signed core-api routes relayed by the web BFF) for development and local Docker; `s3` (presigned PUT/GET) for production | MinIO presigned URLs carry a hostname browsers can't reach in local Docker |

### 4.3 Verified facts available to the evaluator

Only `destination_settings` facts with a source and verified date (the GOV.UK maintenance figures) and the university's directory record. There are **no verified course facts** in the MVP (the directory is future work), so module names, fees and course details are compared only with what the student declared, and anything else the student says is listed as unverifiable rather than marked wrong.

## 5. What the product owner needs to do before a real demo

1. **API keys:** `AI_DEEPGRAM_API_KEY`, plus `AI_ANTHROPIC_API_KEY` or `AI_OPENAI_API_KEY` for the provider chosen by `AI_LLM_PROVIDER` (D-14.5), for the AI service (repo-root `.env` for Docker, or `services/ai/.env`). Without them, interviews record and upload, but evaluation fails and the credit is refunded.
2. **Verify the question sources** in admin → Question bank → Sources (open each URL and confirm the publisher and wording), then approve questions and publish templates. Nothing is visible to students until this is done (rule 18).
3. **Pre-CAS content gap:** with only the URL-backed sources verified, Pre-CAS has **no approved `career_plans` or `academic_background` questions**, so the Pre-CAS demo and full Pre-CAS template can't be published. Resolve 13 §8 question 1 (who published the practice guide) or add sourced questions for those topics.
4. **Calibration:** run the golden set against the real model; have counsellors score at least 50 real answers (12 §8.5.3); add 24 more golden items.
5. **Confirm** the two product rules marked above (readiness caps; extra weak-topic questions).
6. **Production storage:** a private S3 bucket with CORS for the web origin, `RECORDINGS_DISK=s3`.

## 6. Tests

| Suite | Count | Covers |
|---|---|---|
| core-api (Pest, PostgreSQL) | 167 | Selection rules (12 §6.4), the session lifecycle, uploads and signed URLs, timers, re-record rules, credit consumption and refund once, the pipeline with a faked AI service, report building, staff review and recording access, content approval, eSewa signing/verification/replay/tamper/reconciliation, calibration metrics |
| AI service (pytest) | 19 + 1 integration | Schema strictness, evidence checks, red-flag references, guardrails, retries, low-confidence communication, short answers, padding, readiness caps, Deepgram confidence. The integration test runs the real SQL as the `ai_service` role (`AI_IT_*` env) |
| End to end (Playwright) | rewritten | Smoke of every page; a full recorded demo with a fake camera (`E2E_CONTENT_READY=1`) |

Verified manually on 2026-12-02 against a scratch database: sign-in, setup, a 4-question UKVI demo recorded with a fake camera and uploaded, the queued evaluation failing cleanly without API keys, the credit refunded once, and staff sign-in with MFA, the review queue and the question bank.
