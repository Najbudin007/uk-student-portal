# 13 — MVP Architecture and Database Schema (Phase 0)

Version: 0.3 · Date: 2026-11-30 · Status: **For review.** Updated after the M-3, M-4 and M-6 decisions, and with Phase 1 (accounts and sign-in, §10). Built and tested on branch `feat/interview-mvp`. Phase 1 starts after approval.

This file describes what Phase 0 built: the services, who owns which data, and the full database schema for the MVP in `12-mvp-interview-platform.md`. The SQL lives in `services/core-api/database/migrations/2026_11_30_*`; this file explains it. The complete generated DDL (all tables, enums, constraints, triggers and the provenance view) is in [`13-schema.sql`](13-schema.sql) for line-by-line review.

---

## 1. What Phase 0 delivers

| Item | Where | Checked by |
|---|---|---|
| Core API, Laravel 12 on PHP 8.3 | `services/core-api` | 70 Pest tests against PostgreSQL 16; Pint; `composer audit` clean |
| AI service, FastAPI on Python 3.12 | `services/ai` | 4 pytest tests; ruff; mypy (strict) |
| Database schema, 60 tables | `services/core-api/database/migrations` | Migrate, roll back to empty, migrate again; tests below |
| Reference data and initial question bank | `services/core-api/database/seeders` | Seeding twice creates no duplicates (tested) |
| Local stack: Postgres, Redis, MinIO, core-api, queue worker, AI service | `compose.yaml`, `infra/docker` | `docker compose config` valid; Postgres init script run against Postgres 16 |
| CI | `.github/workflows/ci.yml` | Web typecheck and build, core-api, AI service, compose validation |
| Highlighted preparation tip | `apps/web/src/components/interview/practice-tip.tsx`, guide page and interview setup | Typecheck; screenshots at desktop and phone widths |

---

## 2. Architecture

```mermaid
flowchart LR
  subgraph Clients
    W[apps/web<br/>student portal<br/>Next.js]
    A[apps/admin<br/>staff dashboard<br/>Phase 2+]
  end
  subgraph Platform
    API[core-api<br/>Laravel 12<br/>source of truth]
    Q[queue worker<br/>Laravel]
    AI[ai service<br/>FastAPI]
  end
  PG[(PostgreSQL 16)]
  R[(Redis<br/>cache, queues,<br/>rate limits)]
  S3[(Private object storage<br/>MinIO / S3<br/>recordings)]
  LLM[AI model provider]
  PAY[eSewa / Khalti]

  W -- "/api/v1 via BFF<br/>httpOnly cookie" --> API
  A -- "/api/v1/admin" --> API
  W -- "presigned PUT<br/>(one answer)" --> S3
  API --> PG
  API --> R
  API -- "presign, delete" --> S3
  API -- "jobs" --> Q
  Q -- "internal token" --> AI
  AI -- "ai_service role:<br/>read core, write AI tables" --> PG
  AI -- "read answer audio" --> S3
  AI -- "transcripts only,<br/>no video, no PII" --> LLM
  API -- "initiate + verify<br/>server-to-server" --> PAY
  PAY -- "redirect / callback" --> API
```

| Service | Owns | Never does |
|---|---|---|
| `apps/web` | Screens, the interview room, recording in the browser, upload to the presigned URL | Talk to the database, the AI provider or the payment gateways directly. The prototype's `app/api/interview/*` routes become thin proxies to core-api in Phase 3 |
| `core-api` | Accounts, consents, profiles, question bank, templates, sessions, answers metadata, credits, orders, payments, admin APIs, signed URLs | Call the AI model itself |
| queue worker | Evaluation jobs, payment reconciliation (every 5 min), recording retention and deletion, credit expiry | — |
| `ai` | Follow-up questions, transcription orchestration, evaluation | Write users, profiles, sessions, credits or payments (database grants make this impossible) |

### 2.1 Main flows

**Start an interview.** The web app calls `POST /api/v1/interviews`. Core-api checks the profile and template, then writes the session with a snapshot of the profile and template (so later edits don't change history) and selects the questions (`12 §6.2`). When the first question is shown, the credit is consumed in the same transaction (`credit_ledger` row `session_start`).

**Record an answer.** Core-api returns a presigned PUT URL for one answer (10 minutes, fixed content type, ≤ 60 MB). The browser uploads directly to the private bucket and keeps a copy in IndexedDB until core-api confirms the object. Core-api checks size, type and duration, marks the answer `uploaded`, and sets `recording_expires_at` from the retention policy (M-4).

**Evaluate.** On submit, core-api queues a job. The worker asks the AI service to transcribe each answer and evaluate the session. The AI service writes `interview_answer_transcripts`, `interview_evaluations` and `interview_answer_feedback`, then calls back. If the AI fails twice, the basic local engine writes a report marked `basic_fallback`, and core-api refunds the credit (`session_refund`).

**Pay (eSewa or Khalti).** The web app creates an order (`Idempotency-Key` header; the server computes the price). Core-api creates a `payment_attempt` and returns the Khalti `payment_url` or the signed eSewa form. On the provider's redirect, core-api stores the raw payload (`payment_webhook_events`, deduplicated), **verifies server-to-server** (Khalti lookup by `pidx`; eSewa signature plus status API), checks the amount, and only then marks the attempt `completed`, the order `paid`, and grants credits in one transaction. The redirect alone never grants anything.

---

## 3. Who can write what

| Data | Written by | Read by AI service |
|---|---|---|
| `users`, `consents`, `application_profiles`, `audit_logs` | core-api | **No** |
| Question bank, templates, rubrics, prompts | core-api (admin) | Yes |
| `interview_sessions`, `interview_session_questions`, `interview_answers` | core-api | Yes (it gets the profile only through the session's `context_snapshot`) |
| `interview_answer_transcripts`, `interview_evaluations`, `interview_answer_feedback`, `ai_usage_logs` | **AI service only** | Yes |
| `evaluation_reviews` (staff corrections) | core-api | No |
| Orders, payments, credits, `free_demo_claims` | core-api | **No** |

This is enforced by Postgres grants on the `ai_service` role (migration `000006`), not just by convention. Tests connect as `ai_service` and confirm it gets "permission denied" on users, profiles, consents, orders, payments, credits and audit logs, and on writes to sessions.

---

## 4. Schema

### 4.1 Conventions (all tested)

- `id BIGINT GENERATED ALWAYS AS IDENTITY`; `public_id CHAR(26)` ULID on anything exposed in URLs.
- Every timestamp is `timestamptz`, and the database session runs in UTC (rule 12). A test fails if any `timestamp without time zone` column exists.
- Money is `*_minor BIGINT` plus `currency CHAR(3)` (rule 11). A test fails on any non-bigint `_minor` column or any float column.
- Every table except pure join tables has `created_at` and `updated_at`. Business tables have `deleted_at`; admin-managed tables have `created_by` and `updated_by`.
- Native Postgres enums, as in `02 §1`. Values are only ever added.
- Append-only tables (`credit_ledger`, `consents`, `audit_logs`, `interview_question_versions`) reject UPDATE and DELETE with a trigger.

### 4.2 Overview

```mermaid
erDiagram
  users ||--o{ application_profiles : "applies with"
  users ||--o{ interview_sessions : takes
  users ||--o{ credit_ledger : "holds credits"
  users ||--o{ orders : places
  users ||--o{ consents : gives
  users ||--o{ real_interview_reports : "reports real interview"

  interview_types ||--o{ interview_templates : "format of"
  universities |o--o{ interview_templates : "university-specific"
  interview_templates ||--o{ interview_template_slots : "topic slots"
  interview_topics ||--o{ interview_template_slots : ""

  interview_topics ||--o{ interview_questions : groups
  interview_questions ||--o{ interview_question_versions : "wording history"
  interview_questions }o--o{ interview_types : "tagged Pre-CAS / UKVI"
  interview_questions ||--o{ question_source_links : "came from"
  question_sources ||--o{ question_source_links : ""
  question_sources }o--o{ interview_topics : "topic-level reports"
  question_sources ||--o{ preparation_tips : ""

  application_profiles ||--o{ interview_sessions : "context for"
  interview_templates ||--o{ interview_sessions : "used by"
  interview_sessions ||--o{ interview_session_questions : asks
  interview_question_versions |o--o{ interview_session_questions : "exact wording asked"
  interview_session_questions ||--o{ interview_answers : "1 attempt (real) / up to 3 (practice)"
  interview_answers ||--o| interview_answer_transcripts : "AI-owned"
  interview_sessions ||--o{ interview_evaluations : "AI-owned"
  interview_evaluations ||--o{ interview_answer_feedback : "per question"
  interview_evaluations ||--o{ evaluation_reviews : "staff corrections"

  orders ||--o{ order_items : contains
  order_items ||--o{ credit_ledger : grants
  orders ||--o{ payment_attempts : "eSewa / Khalti"
  payment_attempts ||--o{ payment_webhook_events : "raw callbacks"
  orders ||--o{ refunds : ""
  credit_ledger ||--o{ credit_ledger : "draws from lot"
  interview_sessions ||--o| credit_ledger : "consumes 1"
```

### 4.3 Tables by area

**Reference** (`000001`): `currencies` (NPR, GBP and the main source-country currencies), `countries` (GB is the only active destination, rule 8), `destination_settings` (GB: UKVI maintenance figures with source URL and verified date), `feature_flags` (`mvp.interview` on; `mvp.payments` and `mvp.debrief` off until their phases).

**Identity and consent** (`000002`): as in `02 §3`. `users` (students can't have a password, staff must have an email), `otp_challenges`, `signup_tokens`, `social_accounts`, `refresh_tokens`, `password_reset_tokens` (staff), `login_attempts` (partitioned), `consents` (append-only; types include `ai_processing`, `recording`, `session_review`), `audit_logs` (partitioned, append-only), plus spatie roles and permissions and Sanctum tokens for the future mobile app.

**Question bank** (`000003`):

| Table | Purpose |
|---|---|
| `universities` | Minimal list for university-specific questions and templates (the full directory is future work) |
| `application_profiles` | One per university and course a student applies to. Only the fields in `12 §5.3`; refusal details are allowed only if refusals is true |
| `interview_types` | `uk_pre_cas` and `uk_ukvi`, each with `country_id` (rule 7). The free demo is a 4-question template of either type, not a separate type |
| `interview_topics` | 24 topics, including `application_research`, `university_knowledge`, `post_study_plans`, `family_background`, `working_in_uk` and `travel_plans`, added for the sources |
| `question_sources` | One row per source: one of the five classifications, publisher, publisher type, URL, **the source's own claim** (quoted), `reports_asked` (the source says these were asked in real interviews), document version, reported month, verification status, who verified it and when |
| `question_source_interview_types`, `question_source_topics` | **The source's interview context** (which interview it is about), and topic-level reports |
| `interview_questions` | Topic, difficulty (null until rated), level, university, status (`draft → in_review → approved → retired`). Approval needs a reviewer |
| `interview_question_versions` | Immutable wording plus `condition` (for example `{"gap_years_gte": 1}`), assessor guidance and follow-up hints. Sessions record the exact version asked |
| `interview_question_types` | **Where we use a question**: Pre-CAS, UKVI or both. A deferred constraint trigger refuses to approve a question for an interview that no **verified** source covers |
| `question_source_links` | Question ↔ source, with the **exact source wording** and `exact` / `adapted` / `paraphrase` |
| `preparation_tips` | Tips from sources, with `is_highlighted` and where they appear (`guide`, `pre_session`, `report`) |
| view `interview_question_provenance` | One row per question **per interview**: whether a source covers that interview, verified source count, `reported_as_asked` (only from a verified `reports_asked` source in the *same* interview context), `counts_as_sourced`, and the badge source. Unverified and platform sources never produce a badge |

**Interviews** (`000004`): `interview_templates` (purpose `full` or `demo`, timings, question count, follow-ups, ID check, shuffle, platform; a university-specific template can't be published until its format is verified with a URL), `interview_template_slots`, `interview_sessions` (profile and template snapshots, mode, status, one active session per student), `interview_session_questions` (exact text shown; server timestamps for shown, started and ended; follow-ups link to their parent), `interview_answers` (one row per recording attempt; object key only, never a URL; size limit 60 MB; retention expiry; deletion clears the key), `interview_answer_transcripts`, `evaluation_rubrics` (`uk_credibility` v2 active), `interview_evaluations` (one current evaluation per session; engine, model and prompt version), `interview_answer_feedback` (score, verdict, feedback, `should_cover`, `keep_phrases`, with **no column for a model answer**, rule 13), `evaluation_reviews`, `ai_prompts`, `ai_usage_logs` (partitioned), `real_interview_reports` and `real_interview_report_items` (debrief, moderated before entering the bank).

**Billing** (`000005`): `products` (`interview_credit`), `prices` (NPR 50,000 paisa; overlapping prices for one product and currency are impossible), `orders`, `order_items`, `payment_attempts` (`esewa` or `khalti`; `public_id` is sent as Khalti `purchase_order_id` or eSewa `transaction_uuid`), `payment_webhook_events`, `refunds`, `credit_ledger`, `credit_balances`, `free_demo_claims`.

### 4.4 Credits: how the ledger works

Every change is an appended row; nothing is ever edited. A **grant** (positive row: free demo, purchase, refund, staff adjustment) is a "lot" with an optional expiry. Every **use** (negative row: session start, expiry, refund reversal) must name the lot it draws from.

| Event | Row |
|---|---|
| Sign-up | `+1 free_demo` of credit type **`demo`** (once per account, unique index). A keyed hash of the verified phone, or of the Google account for Google sign-ups, goes into `free_demo_claims.claim_hash`, so a deleted and re-created account gets no second demo. Pays only for a 4-question demo template, Pre-CAS or UKVI |
| Payment verified (NPR 500 each) | `+1 purchase` of credit type `interview` per credit, linked to the order item, expiring 12 months later (M-11). Pays only for full interviews; demo credits can never be sold |
| First question shown | `-1 session_start` from the oldest live lot, linked to the session (once per session) |
| Our failure | `+1 session_refund` for that session (once per session) |
| Lot expires | `-n expiry` (written by the expiry job) |

`credit_balances` is updated by a trigger in the same transaction, and `CHECK (balance >= 0)` means a student can never spend a credit they don't have. A draw locks its lot row, so concurrent starts are serialised. **Tested:** 20 parallel connections racing to spend one credit gave exactly 1 success and 19 refusals, and the balance ended at 0.

### 4.5 Rules the database enforces

| Rule | How | Test |
|---|---|---|
| One free demo per student account (M-2, M-3) | Unique index on the ledger for `free_demo`; `free_demo_claims` keyed by phone hash | `CreditLedgerTest` |
| Demo credit pays only for a demo; paid credit only for a full interview | Trigger compares the session template's purpose with the credit type | `CreditLedgerTest` |
| No overspending, no double spending | Balance trigger + CHECK; lot lock; one `session_start` per session | `CreditLedgerTest`, concurrency run |
| Ledger can't be rewritten | Append-only trigger | `CreditLedgerTest` |
| Never trust the payment redirect | `completed` attempts need `verified_at`, the verification payload and a provider ref | `PaymentsTest` |
| Pay once per order; process a callback once | One completed attempt per order; unique `(provider, provider_ref)`; unique `(provider, dedupe_key)` | `PaymentsTest` |
| Order totals can't be tampered | `total = subtotal − discount`; `line_total = unit × quantity` | `PaymentsTest` |
| No re-recording in real-conditions mode | Insert trigger checks the session's mode; practice allows up to 3 attempts | `InterviewRecordingTest` |
| Recordings are private (rule 16) | Key can't be a URL; `uploaded` needs a key and expiry; `deleted` needs the key cleared | `InterviewRecordingTest` |
| No model answers (rule 13) | No such column | `InterviewRecordingTest` |
| Never claim "asked" without a verified source (rule 18) | Provenance view counts verified sources only; verified published sources need a URL and publisher; reports are always `reports_asked`, platform questions never | `QuestionBankTest` |
| Suitable for both never means asked in both (M-6) | Provenance computed per interview context | `QuestionBankTest` |
| A question is approved only for interviews a **verified** source covers (unverified publishers, such as the practice guide, keep their questions unapproved) | Deferred constraint triggers on approval and on tagging | `QuestionBankTest` |
| Pre-CAS and UKVI kept separate | Explicit tags per question, each backed by a source | `QuestionBankTest` |
| Wording history can't change | Immutable versions | `QuestionBankTest` |
| AI service can't touch core data (rule 1) | Postgres grants | `AiServiceRoleTest` |
| Students have no password | CHECK | `ConventionsTest` |

---

## 5. The question bank today

Loaded from `services/core-api/database/seeders/data/question_bank.json` (edit the file and re-run `php artisan db:seed`, or use admin from Phase 2). Each source below was read on 2026-11-30.

| Source | Classification | Context | Says "asked"? | Questions linked |
|---|---|---|---|---|
| [UCB, "Credibility Interviews - Sample Questions"](https://www.ucb.ac.uk/media/cfjppb4p/credibility-interview-sample-questions.pdf) (your list A) | official_published_guidance | UKVI | **Yes**: "used in the past by the UKVI" | 23 (exact wording) |
| [UWS, "UKVI Student Visa Credibility Interview Guide"](https://www.uws.ac.uk/media/7438/ukvi-credibility-interview-guide-1.pdf), Version 11/23 | official_published_guidance | UKVI | No: "Example Questions" | 21 |
| [University of Lincoln, Pre-CAS interview](https://www.lincoln.ac.uk/studywithus/internationalstudents/informationforofferholders/pre-casinterview/) | official_published_guidance | Pre-CAS | No: "may be asked" | 20 |
| [London Met, Credibility interviews](https://www.londonmet.ac.uk/international/advice/visas/student-visa-previously-tier-4/applying/after-youve-applied/credibility-interviews/) | official_published_guidance | UKVI | No: statements such as "UKVI may ask where your money has come from" | 7 (all paraphrases of its statements) |
| [UCB, Credibility interviews page](https://www.ucb.ac.uk/international/visas-and-immigration/credibility-interviews/) | official_published_guidance | UKVI | No: topic headings only | 2 (paraphrases), plus 10 topics |
| "Practice Questions Guide — Credibility Interview Preparation" (your list C) | university_practice_question | Pre-CAS (unconfirmed) | No | 21. **Publisher and URL still unknown**: it is not at any of the three links |
| InterviewReady practice questions | platform_generated_practice | UKVI | Never | 6 |
| 3 student reports (Nov 2026 CAS, Jul 2024 UKVI, recorded Pre-CAS) | student_reported | as reported | Yes (topics only) | 0: topic level; **Reddit links still missing** |

**83 questions**: 38 used for Pre-CAS, 55 for UKVI, 10 for both. Every "both" question has a source in each context, for example "How are you paying for your course?" (Lincoln, Pre-CAS) and "How do you plan to pay for your course?" (UWS, UKVI). All are `in_review` and all sources `unverified`, so nothing is used or badged until staff approve and verify.

**Your 12 suggested UKVI questions:**
- **4 have real source wording**, so the source wording is used:
  - "How will you pay for your remaining…" became UWS "How do you plan to pay for your course?"
  - "Why are you returning to education now…" became UWS "Why are you returning to study now?"
  - "Have you ever had a visa refusal?" became Lincoln's "Have you had any visa refusals in the past?", used for UKVI because UCB's page says officers check refusals.
  - "Who is funding your studies?" is used for UKVI on our platform source.
- **3 are paraphrases of London Met's statements:** source of money, previous UK visa, breaching visa conditions.
- **5 have no source wording**, so they are `platform_generated_practice` and never shown as asked: sponsor's job, tuition paid, large bank transactions, financial evidence submitted, studied in another country.

**Pool depth by topic** (questions available; the no-repeat rule in `12 §6.2` needs about 3× each slot):

| Topic | Pre-CAS | UKVI | | Topic | Pre-CAS | UKVI |
|---|---|---|---|---|---|---|
| why_uk | 3 | 5 | | finances | 3 | 7 |
| why_university | 2 | 2 | | sponsor | 2 | 3 |
| university_knowledge | 1 | 5 | | living_costs | 2 | 1 |
| why_course | 2 | 4 | | accommodation | 6 | 3 |
| course_content | 3 | 6 | | immigration_history | 4 | 6 |
| application_research | **0** | 1 | | career_plans | 3 | 3 |
| academic_background | 2 | **0** | | post_study_plans | **0** | 2 |
| study_gap | 1 | 3 | | ties_home | 1 | **0** |
| english | 3 | **0** | | working_in_uk | **0** | 1 |
| visa_rules | **0** | 1 | | travel_plans | **0** | 1 |
| family_background | **0** | 1 | | intro, work_experience, dependants | **0** | **0** |

UKVI now has a real finance, sponsor and immigration-history pool. Thin spots remaining: Pre-CAS `university_knowledge`, `study_gap`, `ties_home`; UKVI `english`, `academic_background`, `living_costs`; and no introduction questions anywhere.

Against the launch target of 150 questions with at least 40% from published guidance or real reports: 78 of the 83 come from published sources, and **62 of them have a source with a URL that staff can verify now**. That is 41% of 150, just over the target once verified. The other 16 depend on the practice guide (15 have no other source; "Who is funding your studies?" uses it for Pre-CAS). They **can't be approved** until the guide is verified (enforced in the database), and count once its publisher is known. The remaining 67 questions to reach 150 can come from any source.

Four draft templates are seeded: general Pre-CAS (recorded, 10 questions), general UKVI (live, 10 questions), and a **4-question free demo of each**. Their timings are our own choice from the prototype, not a university's published format. They use only topics the current pool can fill (tested).

---

## 6. Changes from earlier spec files, and why

| Change | Why |
|---|---|
| **Laravel 12** instead of 11 (`00 §6`, `CLAUDE.md` updated) | Laravel 11's security support ended in March 2026. 11.57.2, the last release, has 5 open advisories, one rated high (CRLF injection in the email rule). Laravel 12.74 has none. The app structure is the same |
| Composer dependencies locked to be compatible with PHP 8.2 and 8.3 | Docker and CI run PHP 8.3 as specified. The only local PHP with a Postgres driver is 8.2, and tests must run against real Postgres |
| `interview_question_templates` (`02 §10`) replaced by `interview_questions` + `interview_question_versions` + provenance tables | M-6 needs sources, verification and exact wording; sessions need the exact version asked |
| Recordings per answer (`interview_answers`) instead of `interview_sessions.recording_path` | One recording per question, per-attempt practice mode, per-answer deletion and retention |
| Quota (`07 §1.6`) replaced by the credit ledger | As already set by `11 §11`; simplified to students only (consultancy credits are future work) |
| No `pgvector` / embeddings yet | Nothing in the MVP uses them; added when retrieval is needed |
| Staff sign-in moved from Phase 0 to Phase 1 | Built together with student sign-in, sharing the same token and audit code |
| New rule 18 in `00 §4` | Your M-6 instruction ("do not invent questions and label them as previously asked") as a tested rule |
| No `warm_up` interview type; `template_purpose` (`full`/`demo`) and credit type `demo` instead | M-3: the warm-up is the free demo, in either format |
| Source types renamed to your five classifications, plus `reports_asked` | M-6 (2026-11-30): what a source says about "asked" is separate from its classification |

---

## 7. Not yet verified

- **The Docker stack has not been started.** This machine's user can't access the Docker daemon (not in the `docker` group). `compose.yaml` passes `docker compose config`, and the Postgres init script runs against Postgres 16, but containers, the MinIO bucket script and the Dockerfiles are untested. Run `docker compose up --build` once with Docker access.
- **CI has not run on GitHub**, because nothing has been pushed.
- The MinIO images use `latest`; pin a release tag before relying on them.
- Partitioned tables (`audit_logs`, `login_attempts`, `ai_usage_logs`) use a default partition only. A monthly partition job comes with load testing (Phase 7).

---

## 8. Questions for your review

1. **The "Practice Questions Guide" (list C).** It isn't at any of the three links. Who published it, and where? Until then its 21 questions stay unverified, and it stays Pre-CAS only.
2. **The three Reddit reports.** Send the links so they can be verified as student reports.
3. **Bournemouth University's UKVI guide.** You mentioned it, but no link was included. Send it and I'll add its questions with their own wording.
4. **The 5 platform questions** (sponsor's job, tuition paid, large bank transactions, financial evidence, studied in another country). Keep them as our own practice questions, or replace them when a source with real wording turns up?

---

## 9. Run it

```bash
docker compose up --build                                  # Postgres :54320, Redis, MinIO :9000/:9001, core-api :8080, AI :8000
docker compose exec core-api php artisan migrate --seed

# without Docker (what Phase 0 was tested with): a local Postgres 16 with the ai_service role
cd services/core-api && cp .env.example .env && php artisan key:generate   # then point DB_* at your Postgres
php artisan migrate --seed && vendor/bin/pest
cd services/ai && uv sync && uv run pytest
```

---

## 10. Phase 1: accounts and sign-in (built)

Migration `000007` adds `refresh_tokens.audience` (student or admin), `users.mfa_last_timestep`, `mfa_challenges` and `reauth_grants`. All endpoints are under `/api/v1` and use the error envelope in `01 §3` with `X-Request-Id`.

| Area | Endpoints | Rules enforced (each has tests) |
|---|---|---|
| Phone sign-in | `POST auth/otp/request`, `auth/otp/resend`, `auth/otp/verify`, `auth/signup/complete` | `04 §3.4`: HMAC'd codes, 5 min, 5 tries then locked, 10 wrong per phone per hour, resend 30/60/120 s, 5 sends per hour and 10 per day per phone, 10 per IP per hour, CAPTCHA (Turnstile) after 3 per IP in 10 min, mobile numbers of allowed countries only, same response for new and existing numbers. A code only works for the purpose it was issued for |
| Google sign-in | `POST auth/oauth/google/token` | ID token signature (Google JWKS), audience, issuer, expiry, one-time nonce, verified email. Links only to an account whose email is already verified |
| Sign-up | `POST auth/signup/complete` | Consents recorded (terms, privacy, AI processing, marketing); student role; one free demo keyed to the phone or Google account (`free_demo_claims.claim_hash`), timezone from country |
| Tokens | `POST auth/refresh`, `POST auth/logout` | Students: 15-minute access token, 30-day rotating refresh token. Reuse of a used refresh token revokes the whole family. Token abilities keep student and staff apart |
| Account | `GET/PATCH me`, `GET me/credits`, `GET me/sessions`, `DELETE me/sessions/{id}` | Device list with "this device"; sign out one device or all |
| Re-auth | `POST me/reauth/otp/request`, `me/reauth/otp/verify`, `me/reauth/google` | Single-use grant valid 5 minutes, required for phone change, Google unlink, data export and account deletion |
| Phone and Google | `POST me/phone/otp/request`, `me/phone/verify`, `me/google/link`, `DELETE me/google` | Adding a phone needs only its own code; changing needs re-auth first, then signs out other devices. A number or Google account used by another account is refused. Google can't be unlinked if it's the only sign-in method |
| Data rights | `GET me/export`, `DELETE me`; `php artisan users:erase-deleted` (daily) | Export as a JSON download. Deletion signs out everywhere, removes profiles and sign-in links at once; personal details erased after 30 days, financial records kept with an anonymised owner |
| Application profiles | `me/application-profiles` (list, create, show, update, delete) | Only the student's own (404 otherwise); spec 12 §5.3 fields and validation |
| Staff | `POST admin/auth/login`, `admin/auth/mfa`, `GET admin/me`, `POST admin/auth/logout`; `php artisan staff:create` | Email + password (12+ characters, breached-password check) + mandatory authenticator code. Enrolment on first sign-in; codes can't be replayed; 5 failures per email in 15 min lock it; 8-hour session cap, 30-minute access token; audit-logged. Staff accounts are created by an operator, never self sign-up |

The web app talks to these only through its BFF (`apps/web/src/app/api`): tokens in httpOnly cookies, CSRF double-submit on every write, an allow-list for the `/me` proxy, and the student's IP forwarded to a core-api that trusts only configured proxies.

**Still needed from the product owner:** an SMS provider account (only the test numbers work until then), the Google client's *Authorized JavaScript origins*, and Cloudflare Turnstile keys.
