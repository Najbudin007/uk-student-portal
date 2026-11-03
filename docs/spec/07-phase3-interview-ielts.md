# 07 — Phase 3: AI University Interview and IELTS Preparation

Flags: `phase3.interview`, `phase3.ielts`. The user said these are a core focus ("better AI based interviews and mock tests"), so quality targets here are explicit and measured.

---

## 1. AI University Interview engine

### 1.1 Interview types (UK, `interview_types.country_id = GB`)

| Code | Purpose | Typical length | Categories |
|---|---|---|---|
| `uk_university_credibility` | University admissions/credibility check | 10–15 min | Course choice, university choice, academic background, career plans, finances, ties to home |
| `uk_pre_cas` | University Pre-CAS interview | 10–20 min | Same plus course content specifics, accommodation plans, cost knowledge, study gap, previous refusals |
| `uk_ukvi_credibility` | UKVI Home Office credibility interview | 10–20 min | Genuine student intent, immigration history, funding source, post-study plans, English fluency |
| `general_practice` | Warm-up | 5 min | Introductions |

Config lives in `interview_types.config` (category weights, number of questions, follow-up depth, persona tone). Nothing UK-specific is hardcoded in the engine.

### 1.2 User stories
| ID | Story |
|---|---|
| INT-1 | As a student, I pick an interview type and the course/university it's for (prefilled from shortlist) |
| INT-2 | I confirm my context (course, university, intake, funding source, sponsor, gap years, previous refusals) so questions are personalised |
| INT-3 | I do the interview by voice (default) or text, with a realistic AI interviewer who asks follow-ups based on my answers |
| INT-4 | I get a report: overall score, per-criterion scores, strengths, improvements, flagged inconsistencies, model answers for weak questions |
| INT-5 | I can replay my audio and read the transcript |
| INT-6 | I can retake and see progress over time |
| INT-7 | I get a personalised prep plan (topics to research, e.g. module names, city costs) built from verified course data |
| INT-8 | I can delete recordings at any time |

### 1.3 Session state machine
`scheduled → in_progress → (completed | abandoned) → evaluating → evaluated | failed`
- Abandoned if no turn for 5 min; partial evaluation offered if ≥ 3 answered questions.

### 1.4 Architecture
- core-api: `POST /api/v1/interviews` creates session with `context_snapshot` (from verified course data + student declarations), checks quota, returns `session_id`.
- `POST /api/v1/interviews/{id}/session-token` → 5-min token for the realtime channel.
- ai-service realtime: WebSocket `wss://ai.{domain}/v1/interviews/{id}/stream`.
  - Client streams audio (Opus, 16 kHz) → streaming STT → turn detection (VAD, 1.2 s silence) → interviewer LLM (streamed) → TTS → audio back.
  - Target: first audio byte of interviewer reply ≤ 1.5 s p95 after student stops speaking.
- Question planning: at start, the planner selects categories and seed questions from `interview_question_templates` (RAG over templates + `interview_knowledge_chunks` for official guidance) and the course facts; follow-ups generated per turn (max depth from config).
- Each turn persisted to `interview_turns` (async batch write every 5 s).
- On end: `evaluate` job → rubric-based evaluation by LLM with structured output, plus deterministic metrics (speaking rate, filler-word ratio, answer length, silence) → `interview_evaluations`; core-api notified by callback.

### 1.5 Rubric (default `uk_credibility_v1`)
| Criterion | Weight | Signals |
|---|---|---|
| Course & university knowledge | 0.20 | Mentions accurate modules/facts that match verified course data |
| Rationale & career plan | 0.20 | Coherent link between background, course, career |
| Financial understanding | 0.15 | Knows tuition, living costs, funding source consistently |
| Consistency | 0.15 | No contradictions with own earlier answers or declared context |
| Genuine intent | 0.15 | Clear return/post-study plan, no red flags |
| Communication | 0.15 | Fluency, clarity, coherence (not an English test score) |
Output 0–100 per criterion, overall weighted, plus `red_flags` list (e.g. "Stated tuition £12,000; course tuition is £17,500").

### 1.6 API
```
GET  /api/v1/interview-types?country=GB
POST /api/v1/interviews {interview_type, course_id?, mode:'voice'|'text', declarations:{funding_source, sponsor_relation, gap_years, previous_refusals}}
POST /api/v1/interviews/{id}/session-token
POST /api/v1/interviews/{id}/turns   (text mode) {text}
POST /api/v1/interviews/{id}/end
GET  /api/v1/interviews?page=
GET  /api/v1/interviews/{id}          (status, transcript, evaluation)
GET  /api/v1/interviews/{id}/recording (signed URL)
DELETE /api/v1/interviews/{id}/recording
GET  /api/v1/me/interview-progress
```

### 1.7 Acceptance criteria
1. Follow-up relevance: in a golden set of 50 scripted sessions, ≥ 90% of follow-ups reference the student's previous answer (LLM-judge + human spot check of 20%).
2. Consistency detection: seeded contradictions (tuition, sponsor, course name) are flagged in ≥ 90% of golden sessions.
3. Interviewer never says the student will pass, be admitted or get a visa (guardrail test on 500 generated turns, zero hits).
4. Voice latency p95 ≤ 1.5 s to first audio at 2,000 concurrent sessions in load test.
5. Evaluation completes ≤ 30 s p95 after `end`.
6. Context uses only verified course facts; if a fact is unverified the interviewer does not quote it.
7. Recording deletion removes object storage file and nulls paths within 1 min.
8. Quota: free plan N sessions/month (config); exceeded → 402 `quota_exceeded` with upgrade info.

## 2. IELTS engine (destination-agnostic shared service)

### 2.1 Scope
- Academic module first (General Training later via format config).
- Skills: Listening (4 parts, 40 Qs), Reading (3 passages, 40 Qs), Writing (Task 1 academic, Task 2), Speaking (Parts 1–3).
- Modes: **drill** (single task), **sectional** (one full skill), **full mock** (all four, timed; speaking can be scheduled separately).

### 2.2 User stories
| ID | Story |
|---|---|
| IEL-1 | I take a diagnostic to get an estimated band per skill |
| IEL-2 | I practise Writing Task 1/2 and get criterion feedback (Task Achievement/Response, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy) with band estimates, highlighted errors and an improved version |
| IEL-3 | I practise Speaking Parts 1–3 with an AI examiner by voice and get Fluency & Coherence, Lexical Resource, Grammar, Pronunciation feedback |
| IEL-4 | I take Reading/Listening tests that are auto-marked with raw-to-band conversion and explanations per question |
| IEL-5 | I take a full timed mock under exam conditions |
| IEL-6 | I see progress per skill over time vs the requirement of my shortlisted courses ("You need Writing 6.5; current estimate 6.0") |
| IEL-7 | My weakest skills drive recommended drills |

### 2.3 Scoring
- Reading/Listening: deterministic `answer_key` matching (normalised case/spelling variants list) → raw score → band via `scoring_rubrics.band_mapping`.
- Writing: LLM rubric evaluation with structured JSON per criterion (0–9 step 0.5) + deterministic checks (word count penalty, task type), averaged and rounded per official rounding rules stored in rubric config. Two independent evaluations at temperature 0; if they differ by > 0.5 on any criterion, a third run decides; `confidence` stored.
- Speaking: STT transcript + prosody features (speech rate, pause ratio, pronunciation confidence from STT/pronunciation API) + LLM rubric evaluation.
- All AI scores labelled "Estimated band, not an official IELTS score".

### 2.4 Quality targets
- Calibration set: ≥ 300 writing scripts and ≥ 150 speaking samples with expert human bands (admin-uploaded, consented).
- Writing: mean absolute error ≤ 0.5 band vs expert; ≥ 85% within ±0.5.
- Speaking: MAE ≤ 0.6; ≥ 80% within ±0.5.
- CI runs the calibration suite on prompt/model change; a regression > 0.1 MAE blocks activation of the new prompt version.

### 2.5 API
```
GET  /api/v1/exams/ielts/formats
GET  /api/v1/exams/ielts/mock-tests?mode=full|sectional
GET  /api/v1/exams/ielts/drills?skill=writing&task_type=writing_task_2
POST /api/v1/exam-attempts {family:'ielts', mock_test_id? | question_ids[], mode}
GET  /api/v1/exam-attempts/{id}          (questions without answer keys; server tracks timer)
PUT  /api/v1/exam-attempts/{id}/responses/{question_id} {response}   (autosave, idempotent)
POST /api/v1/exam-attempts/{id}/audio/presign {question_id}
POST /api/v1/exam-attempts/{id}/submit
GET  /api/v1/exam-attempts/{id}/result
GET  /api/v1/me/exam-progress?family=ielts
```
Rules: timer enforced server-side (`started_at + duration`); late responses rejected 409; answer keys never sent before submission; one in-progress full mock per user.

### 2.6 Acceptance criteria
1. Reading/Listening raw→band conversion matches rubric table for all 41 raw values (table-driven test).
2. Writing under 150 words (Task 2: under 250) receives the configured penalty and a feedback note.
3. Autosave survives page reload; resume continues the server timer.
4. Evaluation job p95 ≤ 20 s for writing, ≤ 30 s for a speaking part.
5. Progress widget compares current estimate with the highest IELTS requirement on the student's shortlist.
6. Engine code contains no reference to `countries`, UKVI or CAS (static check in CI: grep forbidden tokens in `engines/ielts`).
