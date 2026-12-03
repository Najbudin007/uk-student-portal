# 12 — MVP: UK Pre-CAS and UKVI Interview Practice

Version: 0.3 · Date: 2026-11-30 · Status: **Approved 2026-11-29.** M-1, M-2, M-3, M-4 and M-6 were decided by the product owner. The other defaults in §14 were accepted with the approval. Architecture and schema: `13-mvp-architecture-schema.md`.

This file defines the MVP. It **supersedes the build order in `00 §5`** and narrows `11`: from `11` the MVP uses only the credit ledger (§5.2) and the payment flow (§6). Tenancy, the consultancy portal, referrals and promotions move to the future plan (§2.2). Where this file is silent, the earlier spec files still apply (rules in `00 §4`, auth in `04 §3`, security in `03`, testing in `09`).

---

## 1. What the MVP must achieve

A student applying to a UK university, for a bachelor's or master's, can practise the **real interview they are about to face**: the same format, timers and question topics, and questions that applicants have actually been asked. Afterwards they get honest, specific feedback on their own answers, and they can see themselves improve over several sessions.

The product is only worth paying for if it **raises real readiness**. "Looks like an interview" is not enough. So the MVP measures readiness (§13.2): students who report their real interview outcome tell us whether practice helped.

### 1.1 What we never claim

- We are an **independent practice platform**. We are **not affiliated with, endorsed by or acting for any UK university, UK Visas and Immigration (UKVI) or the Home Office.** This statement appears in the footer, at sign-up, on the interview start screen, on every report and on the payment page.
- A practice score is **not an official university or UKVI result**, and it does not predict or guarantee a CAS, an offer or a visa (rule 6).
- We don't write answers for students to memorise. We help them improve their own true answers (§7.3).

---

## 2. Scope

### 2.1 In the MVP (priority order)

| # | Feature | Section |
|---|---|---|
| 1 | Student registration and profile | §5 |
| 2 | CAS and UKVI question bank | §6 |
| 3 | Video recording and interview timer | §7 |
| 4 | AI answer evaluation and feedback | §8 |
| 5 | Student dashboard and interview history | §9 |
| 6 | Paid interview credits | §10 |
| 7 | Admin: question and student management | §11 |

### 2.2 Future plan (not in the MVP)

University directory, search and compare (`04 §4–8`), AI course matching and consultancy recommendations (`06`), IELTS and PTE (`07 §2`, `08`), counsellor booking (`08`), consultancy tenancy and partner portal (`11 §2–4, §8`), referrals and promo codes (`11 §7`), monthly subscriptions, real-time voice interviewer (`07 §1.4` streaming), mobile apps, other destinations (AU/CA/NZ).

The existing prototype screens for these stay in the code behind Phase 2 flags, switched off.

---

## 3. Realism: how the mock matches the real interview

This is what makes the product useful rather than just another quiz.

### 3.1 Interview categories and formats

The two interview categories stay separate in the question bank, sessions, reports and analytics.

| Category | Format | Who runs the real one | How we simulate it |
|---|---|---|---|
| `pre_cas` | `recorded` | The university, often through a one-way video platform, before issuing a CAS | ID-check step, questions shown and read aloud one at a time in random order after the introduction, fixed think time, recording starts automatically, fixed answer limit, no going back |
| `pre_cas` | `live` | The university's admissions or compliance officer on a video call | An interviewer persona asks questions and **follow-ups** when an answer is vague, generic or doesn't match the student's application |
| `ukvi` | `live` | A Home Office officer, after the visa application | Officer persona; focus on genuine-student intent, funding, immigration history and plans after study; follow-ups on inconsistencies |
| Free demo | either | Practice only | 4 questions in the real Pre-CAS or UKVI format, the student's choice; the one free interview per account (M-3) |

Timings, question counts and follow-up limits come from the **interview template** (§6.3), never from code (rule 7).

### 3.2 Questions that applicants have actually been asked

Every question in the bank records **where it came from**, so we can show and prove realism:

Every question carries **two separate facts**, and they are never mixed up (M-6, updated 2026-11-30):

1. **Where we use it**: its interview category, `pre_cas`, `ukvi` or `both`. It is stored as tags to the destination-scoped interview types `uk_pre_cas` and `uk_ukvi` (rule 7); `both` means tagged to both. A question may be approved for an interview only if at least one **verified** source covers that interview. The database enforces this, so questions from unverified sources stay unapproved and unavailable to students.
2. **What its sources say**: each source has a classification, the interview it is about (its context), and whether the source itself says the questions were **asked** in real interviews (`reports_asked`).

| Classification | What it is | Shown to students as |
|---|---|---|
| `official_published_guidance` | A university's or official body's published guidance (University of Lincoln Pre-CAS page; UCB, London Met and UWS UKVI guidance) | "From {publisher}'s {interview} guidance". If the source says its questions were used (UCB: "used in the past by the UKVI"): "Listed by {publisher} as asked in past {interview} interviews" |
| `university_practice_question` | A published set of practice questions, with no claim they were asked | "Practice question from {publisher}" |
| `student_reported` | A student says they were asked it (§3.3, community reports) | "Reported by students · {interview} · {month year}" |
| `counsellor_contributed` | A counsellor says applicants were asked it | "Reported by counsellors · {interview} · {month year}" |
| `platform_generated_practice` | Written by our team for a topic that guidance or reports describe | "Practice question" (no source badge) |

Rules:
- **Suitable for both never means asked in both.** "Asked" wording appears only when a *verified* source with `reports_asked` covers **the same interview the student is practising**. Example: "Why did you choose this course?" is used for both. In a UKVI session it can say "Listed by University College Birmingham as asked in past UKVI interviews". In a Pre-CAS session it can only say "From University of Lincoln's Pre-CAS guidance". The database view `interview_question_provenance` is computed per question *and* interview.
- Every source stores its publisher, URL (without tracking parameters), its own claim quoted, its interview context, document version where printed, and a **verification status**. Every source starts `unverified`. A staff member verifies it in admin: they open the URL, confirm the publisher and that the question appears. Published sources need a URL and publisher to be verified; reports need a month. Reports are always `reports_asked`; platform questions never are (all enforced in the database).
- **Students see a badge only from a verified source**, and never from a platform source.
- Each link from a question to a source stores the **exact source wording** and how our wording relates to it: `exact`, `adapted` (a university name generalised to `{university}`, or punctuation) or `paraphrase` (our question from a guidance statement, such as London Met's "UKVI may ask where your money has come from").
- Topic-level reports ("students say they were asked about finances") are stored as source topics. They never turn a specific question into "previously asked".
- New questions keep arriving from counsellors and students: admin entry and CSV import (Phase 2), and the in-app debrief (§3.3).

**Content is the product.** The code can't make up "previously asked" questions, and neither will the AI. Real questions must come from the sources above. Launch target (M-6): 150 approved questions, at least 40% from published guidance or real reports. The initial bank (83 questions from 6 published sources, 3 student reports and 6 platform questions) is in `services/core-api/database/seeders/data/question_bank.json`.

### 3.3 Real-interview debrief (feeds the bank)

After a student's real interview, the dashboard asks: "Had your real interview? Tell us what they asked." The student picks the university and the category, ticks the questions from a list or types new ones, and optionally reports the outcome (Pass / Resit / Fail / Waiting). Submissions go to an admin moderation queue (§11). Approved new questions enter the bank as `student_reported`, and existing ones get `report_count + 1`. Over time this keeps the bank current and gives us the outcome data in §13.2. (Whether this is in the MVP: decision M-8.)

### 3.4 Personalisation from the student's application

Questions are filled from the student's **application profile** (§5.2): course, university, city, tuition, funding source, sponsor, gap, previous refusals. Follow-ups and the consistency check compare answers with what the student said they put in their application, because real interviewers do the same.

---

## 4. New non-negotiable rules

Added to `00 §4` and `CLAUDE.md` on approval (2026-11-29), with rule 18 for question provenance (M-6). Each needs an automated test.

13. **No scripted answers.** AI output never gives a full model answer for the student to repeat. Feedback says what a strong answer would *cover* and quotes the student's own words to build on. A post-generation check rejects answer-length scripts in the student's voice.
14. **No judgement of appearance or accent.** Video frames are **never sent to any AI model**; only transcripts and timing metrics are. Prompts forbid judging accent, appearance, ethnicity, skin tone, gender, religion or nationality. Communication is scored on whether a listener can follow the answer, not on accent. A guardrail test checks evaluations for these terms.
15. **Independence disclosure** on the screens listed in §1.1 (e2e test asserts presence).
16. **Recordings are private.** Private bucket, server-side encryption, no public URLs ever. Playback only through a signed URL valid for ≤ 5 minutes, issued after an ownership check. Deletion removes the object within 1 minute.
17. **Collect only what the practice needs.** Every profile field has a stated purpose (§5.3). No document uploads, passport numbers, bank statements or account numbers. The ID-check frame is never stored or uploaded. Personal details are stripped before any AI call (`03 §6`).

---

## 5. Feature 1 — Student registration and profile

### 5.1 Accounts

**Product rules (2026-11-30):**
- **Only signed-in students can take interviews.** Everything about interviews (setup, the interview room, history, reports, and the AI routes behind them) requires sign-in. Visitors can read the home page, the interview guide and the public sample report.
- **Everything a student enters is stored in the database**, against their account: account details, consents, application profiles (university, course, intake, fees, background), and, from Phase 3, every session, the questions asked, answers, recordings, transcripts and reports. Nothing that matters lives only in the browser.
- **One free demo, then payment.** After the free 4-question demo, any further interview, *including a retake of the demo*, needs a paid credit (§10). Until payment succeeds the student is shown the purchase options.


As in `04 §3`: students sign in by **phone + SMS OTP** or **Google**. There are no student passwords. Sign-up asks for first name, last name, country of residence and acceptance of the terms and privacy notice. ACC-1 to ACC-10 from `04 §3.1` are in scope. ACC-11 and ACC-12 are out (they relate to the directory).

Consents recorded in `consents` at sign-up: terms, privacy notice, and **AI processing** (answer transcripts are sent to an AI provider for feedback, with personal details removed). Recording consent is asked separately at the start of every interview (§7.1).

### 5.2 Application profiles

A student can apply to several universities, so they can keep **several application profiles**, one per university and course (for example "University of Leeds — MSc Data Science, Sep 2027"). Each interview is linked to one profile. The interview setup screen prefills from the last profile used.

### 5.3 Profile fields (data minimisation)

| Field | Required | Why we need it |
|---|---|---|
| Study level (undergraduate / postgraduate) | Yes | Picks the question set and template |
| University, course, city, intake, course length | Yes | Questions name them; knowledge is checked against them |
| Key modules (up to 6) | Recommended | "Course content" questions and knowledge check |
| Tuition fee, deposit paid, scholarship (integer minor units + currency) | Yes for tuition | Real interviews test fee knowledge; consistency check |
| Funding source (family / self / loan / scholarship / mixed) | Yes | Funding questions and consistency |
| Sponsor relationship | If funded by someone else | Real interviews ask; consistency |
| Sponsor occupation | Optional | UKVI officers ask; consistency |
| Previous qualification, institution, grade, year completed | Yes (grade optional) | Academic background and study-gap questions |
| Gap explanation | If there is a gap of 1 year or more | Real interviews ask about gaps |
| Work experience (short) | Optional | Rationale and career questions |
| English test taken | Optional | Context for the interviewer |
| Accommodation plan | Optional | Accommodation and living-cost questions |
| Career goal after the course | Yes | Career-plan questions; genuine-intent check |
| Other universities applied to | Optional | "Why this university" follow-ups |
| Previous visa refusals (yes/no + up to 300 characters) | Yes (yes/no) | UKVI asks; marked sensitive, never shown to admins without a support reason |
| Family in the UK, plans to bring dependants (yes/no) | Yes | Visa-rules questions (dependant rules differ by course type) |

**Removed from the prototype:** full name (the interviewer uses the account's first name) and home city.

### 5.4 Acceptance criteria

1. Phone and Google sign-in pass the tests in `04 §3.5`.
2. A profile can't be saved without its required fields. Money fields reject decimals and negative values and are stored as integer minor units.
3. A student sees and edits only their own profiles (authorisation test returns 404 for another student's profile id).
4. Deleting the account erases profiles, transcripts and recordings within 30 days (`02 §13`); recordings within 1 minute of the request.

---

## 6. Feature 2 — CAS and UKVI question bank

### 6.1 Question record

| Field | Notes |
|---|---|
| Category | `pre_cas` / `ukvi` / `both`, stored as tags to `uk_pre_cas` and `uk_ukvi` (destination-scoped, rule 7). Tagging for an interview needs a source that covers it (§3.2) |
| `topic` | intro, why_uk, why_university, university_knowledge, why_course, course_content, application_research, academic_background, study_gap, work_experience, english, career_plans, post_study_plans, ties_home, family_background, finances, sponsor, living_costs, accommodation, immigration_history, visa_rules, dependants, working_in_uk, travel_plans (a table, so admins can add topics) |
| `difficulty` | 1 standard · 2 probing · 3 tough |
| `study_level` | undergraduate / postgraduate / any |
| `university_id` | NULL = general; set = university-specific |
| `subject_area` | Optional (for example Computing, Business, Nursing) for course-specific questions |
| `text` | With placeholders such as `{university}`, `{course}`, `{tuition}`, `{sponsor_relation}` |
| `condition` | Optional rule for when it applies (for example `gap_years >= 1`, `previous_refusals = true`) |
| `what_assessors_look_for` | Short guidance used by the evaluator and shown in feedback |
| `follow_up_hints` | For live formats |
| Provenance | `source_type`, `source_url`, `source_note`, `first_reported_at`, `last_reported_at`, `report_count`, reported universities |
| Workflow | `status` draft → in_review → approved → retired; `version`; `created_by`, `reviewed_by`, `reviewed_at` |

Editing an approved question creates a new version. Past sessions keep the version they used.

### 6.2 Selection rules (per session)

1. The template (§6.3) defines **slots**: topic, how many questions, difficulty range, and whether university-specific questions are preferred.
2. For each slot, eligible questions are those that are approved, match the category, level and conditions, and are either general or for this university. University-specific questions are preferred when the template says so.
3. **No repeats:** exclude questions this student was asked in their last 3 sessions of the same category. If the pool for a slot runs out, take the question asked longest ago.
4. **Target weak spots:** topics where the student scored below 60 last time get one extra question, up to the template's maximum.
5. Recorded formats shuffle every question after the introduction. Live formats keep a natural order.
6. Selection is seeded per session, so a test can reproduce it. Each session stores `question_id` and `version` for every question asked.

### 6.3 Interview templates

`interview_templates`: name, category, format, optional `university_id`, `question_count`, slots, `prep_seconds`, `answer_seconds`, `max_follow_ups`, `id_check`, `shuffle`, expected duration, status. For university-specific mocks, the template carries that university's published format (platform, question count, timings), verified like any other fact (rule 4: `source_url`, `verified_at`).

### 6.4 Acceptance criteria

1. In 1,000 simulated consecutive sessions with a pool of at least 3× the slot size, no question repeats within 3 sessions for the same student.
2. Pre-CAS sessions never contain a question tagged only `ukvi`, and vice versa.
3. A question with an unmet condition (for example a gap question for a student with no gap) is never selected.
4. Retired questions are never selected. Editing creates a new version and leaves past sessions unchanged.
5. A university-specific mock uses that university's template timings, and at least 50% of its questions are university-specific when the pool allows.

---

## 7. Feature 3 — Video recording and interview timer

### 7.1 Before the interview

1. **Pre-flight check:** browser support, camera, microphone level, and an upload speed test. Supported browsers: current Chrome, Edge and Safari (macOS and iOS), and Chrome on Android. Others get a clear message.
2. **Recording consent screen:** what is recorded, where it is stored, who can see it (only the student, plus our support team if the student flags the session for review), how long it is kept (§14, M-4), and how to delete it. The student must tick to continue. Saved in `consents`.
3. **Mode:** *Real conditions* (no review, no re-record; the default) or *Practice* (review each answer and re-record up to 2 times). Recorded Pre-CAS in real conditions can never be re-recorded, as in the real interview. The report shows which mode was used.
4. **Credit check:** a credit is consumed when the first question is shown, not earlier (§10.3).

### 7.2 During the interview

- Each question is shown and read aloud in a British voice. The student can mute the voice, and live formats offer one "please repeat".
- **Think timer** (recorded formats): when it ends, recording starts automatically.
- **Answer timer:** recording stops automatically at `answer_seconds`. The student can stop earlier.
- Always visible: question counter ("Question 4 of 10"), progress bar, recording indicator, time remaining.
- Live formats: after each answer, the server decides whether to ask a follow-up (up to `max_follow_ups`). A follow-up or the next question must appear **within 4 s (p95)** of the answer ending.
- Leaving the tab during an answer is counted and shown in the report, as real platforms may flag it.
- Timers are **server-authoritative**: the server stores when each question was shown and each answer started and ended. The client timer is for display. Answers that arrive after the limit plus a 3-second grace are cut at the limit.

### 7.3 Upload and storage

- Each answer is recorded separately (WebM/MP4, about 900 kbps) and uploaded **in parallel with the next question**, by direct PUT to private object storage using a presigned URL. The URL is limited to 10 minutes, a content type and a size of 60 MB or less.
- Until the server confirms the upload, the browser keeps a copy in IndexedDB and retries with backoff. The interview can't be submitted while uploads are pending, unless the student chooses "Submit without the recording for this answer" (the transcript is still used).
- The server checks the uploaded object (size, type, duration roughly matching the timer) before marking it `uploaded`.
- **Transcription is server-side** from the uploaded audio track (decision M-5). The browser's live captions are only a display aid: they work in some browsers only and are not accurate enough to grade. The student can see the transcript and flag "this transcript is wrong".
- Playback: `GET /api/v1/interviews/{id}/answers/{n}/recording` checks ownership and returns a signed URL valid for ≤ 5 minutes.
- Retention (M-4): video is deleted automatically after **90 days**, set by `RECORDING_RETENTION_DAYS` so it can change without code. Students are told the period on the consent screen before recording. Transcripts, scores and feedback are stored separately and kept for the life of the account unless the student deletes them. The student can delete one recording, all recordings of a session, or the whole session at any time. 90 days is a product decision; the privacy policy and consent text must state it, and it is not by itself a claim of compliance with every privacy law.

### 7.4 Acceptance criteria

1. A full 10-question recorded Pre-CAS session completes on every supported browser in the e2e device matrix, with every answer uploaded and playable.
2. If the network drops mid-answer, the recording is kept locally and uploads when the connection returns. No answer is silently lost (e2e test with simulated offline).
3. In real-conditions mode, the API rejects a second recording for the same question with 409.
4. A recording URL from another student's session returns 404. Signed URLs expire after 5 minutes. No recording object is publicly readable (bucket-policy test).
5. Deleting a recording removes the object and nulls the key within 1 minute.
6. The ID-check frame never leaves the browser (network assertion in e2e).

---

## 8. Feature 4 — AI answer evaluation and feedback

### 8.1 Inputs

The transcript of every answer, timing metrics (think time used, answer length, words per minute, filler words, timeouts, tab-leaves), the application profile snapshot, each question's `what_assessors_look_for`, and verified facts (GOV.UK figures with `verified_at`, from destination config). **No video frames and no audio** are sent to the evaluator (rule 14).

### 8.2 Rubric `uk_credibility_v2`

The weights are proposed and will be calibrated in Phase 4 (§8.5).

| Criterion | Weight | What it measures |
|---|---|---|
| Relevance | 0.15 | Answers the question that was asked |
| Course and university knowledge | 0.20 | Accurate modules, facts, fees and living costs that match the application and verified facts |
| Specificity and depth | 0.15 | Concrete reasons and examples rather than generic statements |
| Consistency | 0.20 | No contradictions with the application or with earlier answers (red flags) |
| Structure and clarity | 0.10 | Clear point, reason and example; easy to follow |
| English communication | 0.10 | Comprehensibility: could a listener follow it? **Not accent.** |
| Organisation and delivery | 0.10 | Uses the time well, not too short or too long, few long hesitations |

Red flags (for example "Said tuition is £12,000; your application says £17,500") are listed separately with the question they came from.

### 8.3 Output

- Overall practice score (0–100) and a readiness band (*Needs work / Getting there / Interview-ready*). Which one leads is decision M-9.
- **Free demo:** a basic score and a short feedback summary only (overall score, readiness band, 2 strengths, 2 improvements), enough to show the value before paying. The full report is for paid interviews.
- A score per criterion with a one-line reason.
- A score per question with feedback: what was good, what was missing, **what a strong answer would cover** (bullet points), and the student's own phrases to keep. No full model answer (rule 13).
- Strengths, areas to improve, red flags.
- A prep plan: topics to research (for example "Find two modules in Semester 1", "Know your monthly living-cost figure"), built from verified facts and the student's profile.
- **Recommended questions for the next session**, drawn from the bank for the weakest topics. These feed §6.2 rule 4.
- The label "Practice assessment — not an official university or UKVI result" on every report.

### 8.4 Processing

- Evaluation runs as a background job after submit. Target: report ready in **60 s or less (p95)**. The screen shows progress.
- Retried twice on failure. If the AI service is down, the deterministic local engine produces a basic report labelled "Basic report — full AI feedback unavailable", and the credit is refunded automatically (§10.3).
- The model and prompt version are stored with each evaluation. Prompts live in `ai_prompts` (`02 §11`).
- Low-confidence evaluations go to the admin review queue, as do sessions the student flags ("this feedback is wrong"). This includes evaluations where the transcription confidence was low or the checks rejected the first output.

### 8.5 Quality acceptance criteria

1. **Golden set:** at least 40 scripted sessions (strong, average and weak answers; bachelor's and master's; Pre-CAS and UKVI) with expected scores and seeded contradictions. At least 90% of seeded contradictions are flagged, and no strong session is rated *Needs work*.
2. **Stability:** the same session evaluated 3 times varies by 6 points or less overall.
3. **Human calibration:** before launch, experienced counsellors score 50 real practice sessions. Mean absolute difference from the AI is 10 points or less overall, and every criterion is within 15.
4. **Guardrails:** across 500 generated reports, zero outcome guarantees (rule 6), zero full scripted answers (rule 13) and zero references to accent or appearance (rule 14).
5. Low transcription confidence never lowers the English communication score; it shows a "transcript may be inaccurate" note instead.
6. CI runs the golden set on every prompt or model change, and a regression blocks activation.

---

## 9. Feature 5 — Student dashboard and interview history

- **Summary:** total sessions, latest and best score per category, credits remaining, next recommended practice.
- **Progress over time:** overall score per session (line chart, Pre-CAS and UKVI as separate series) and a score per criterion and topic, so the student sees which topics improved.
- **History:** a list of sessions (date, category, format, university, mode, score, status). Each opens its report, transcript and recordings, with a retention countdown on each recording ("Deleted automatically in 64 days").
- **Saved feedback:** feedback items the student pins, plus open prep-plan items with checkboxes.
- **Profiles:** application profiles, editable.
- **Real interview:** the debrief prompt (§3.3, if M-8 is approved) and the outcome report.
- **Credits:** balance, purchase history, "Buy credits".

Acceptance criteria: a student sees only their own data (authorisation tests); history paginates (cursor) and loads in 500 ms or less at p95 with 200 sessions; scores in charts match the stored evaluations exactly.

---

## 10. Feature 6 — Paid interview credits

### 10.1 Products (M-2 and M-3, decided 2026-11-29 and 2026-11-30)

| What | Price |
|---|---|
| **Free demo:** one 4-question demo interview per student account. The student chooses Pre-CAS or UKVI. It gives a basic score and a short feedback summary | Free, once per account. A separate `demo` credit type pays only for demo templates; the verified phone is also remembered, so deleting and re-creating an account can't claim a second demo |
| **Interview credit:** every full interview after the demo | **NPR 500** (50,000 paisa), bought through eSewa or Khalti. Pays only for full interviews |

There is no separate warm-up: the free demo replaces it, so there is one free experience, not two.

Admins manage products and prices (§11). Prices are stored in `prices` with `active_from` and `active_to`, so a price change never alters a past order. Money is integer minor units (rule 11).

### 10.2 Ledger and payments

These follow `11 §5.2` (append-only `credit_ledger`, `credit_balances` updated in the same transaction with row locks, idempotency keys) and `11 §6` (server-computed orders, payment attempts, **server-to-server verification, never trusting the redirect**, a reconciliation job every 5 minutes, refunds recorded by finance). Payments go through **eSewa and Khalti** in NPR (M-1). The payment code sits behind a `PaymentProvider` interface so a second gateway can be added without touching orders or the ledger.

### 10.3 Consumption and refunds

- A credit is consumed **when the first question is shown**. Abandoning the pre-flight check costs nothing.
- After the free demo is used, starting **any** interview (a new one or a retake) with no paid credit returns `402 payment_required`; the web app sends the student to buy a credit through eSewa or Khalti, and the interview starts only after the payment is verified server-side.
- **Automatic credit refund** if the session ends `failed` because of us: AI outage, our upload or server error, or evaluation falling back to the basic report. Sessions the student abandons are not refunded (M-12).
- Starting a paid session without a credit returns `402 payment_required` with purchase options.
- Credits expire 12 months after purchase (M-11). The free demo does not expire. The dashboard warns 30 days before.

### 10.4 Acceptance criteria

The criteria in `11 §12` items 1–4 and 8 apply, plus: one free demo per student account, and not again after deleting and re-creating an account with the same phone; the refund on failure is applied exactly once.

---

## 11. Feature 7 — Admin: question and student management

`apps/admin`, staff sign in with email, password and mandatory MFA (`03 §5`). All changes are audit-logged.

| Area | MVP capabilities |
|---|---|
| Questions | List and filter (category, topic, difficulty, level, university, source, status), create, edit (new version), review and approve, retire, CSV import with validation report, provenance fields, usage statistics (times asked, average score) |
| Templates | Create and edit interview templates and slots, preview a sample session |
| Universities | Minimal list (name, city, status) for university-specific questions and templates, with verified format details. The full directory is future work |
| Debriefs | Moderation queue for real-interview reports (if M-8): approve, merge with an existing question, reject |
| Students | Search by name or phone, view profile, sessions, reports, credits and consents; adjust credits with a mandatory reason; suspend or reactivate; export data; start erasure |
| Evaluation review | Queue of flagged and low-confidence evaluations: see the transcript (and recording **only** if the student flagged that session, which is their consent), override a score or comment with a reason. The student sees "Reviewed by our team" |
| Products and payments | Products and prices, orders and payment attempts (read-only), reconciliation status, record a refund |
| Analytics (basic) | Sign-ups, sessions by category, completion rate, free → paid conversion, average score change between first and third session, AI cost per session, reported real outcomes |

### 11.1 Staff roles (MVP)

| Role | Can |
|---|---|
| `super_admin` | Everything, including staff management |
| `content_manager` | Questions, templates, universities, debrief moderation |
| `support_staff` | Students (view, suspend, data export), evaluation review queue, credit adjustments up to a set limit |
| `finance_admin` | Products, prices, orders, payments, refunds |

The permission matrix and authorisation tests follow `03 §3` and `03 §7`. Staff can never see a student's recordings unless the student flagged that session, and never see refusal details without a recorded support reason.

---

## 12. Architecture (MVP)

- `apps/web` (Next.js): the existing prototype screens move from mock data and localStorage to the API, one feature at a time. Its current `app/api/interview/*` routes become thin proxies (BFF) and stop calling the AI provider directly.
- `services/core-api` (Laravel 12): source of truth for users, profiles, questions, templates, sessions, answers metadata, credits, orders and payments (rule 1). Queues on Redis (Horizon).
- `services/ai` (FastAPI): question wording and follow-ups, transcription orchestration, evaluation. It reads through the Laravel internal API and writes only AI-owned tables (rule 1). The prompt logic in `apps/web/src/lib/interview/server/claude.ts` moves here.
- PostgreSQL, Redis, S3-compatible private object storage (MinIO locally).
- `apps/admin` (Next.js), using `packages/ui`.

### 12.1 Schema changes (built in Phase 0: see `13-mvp-architecture-schema.md`)

New or changed tables: `application_profiles`, `interview_questions` (replaces `interview_question_templates`; with versions and provenance), `interview_question_reports` (debrief links), `interview_templates`, `interview_template_slots`, `interview_sessions` (+ `template_id`, `application_profile_id`, `category`, `format`, `mode`, `credit_ledger_id`, `seed`), `interview_session_questions` (question id and version, order, shown/started/ended timestamps, follow-up flag), `interview_answers` (attempt number, `recording_key`, duration, transcript, transcription confidence, upload status, `deleted_at`), `interview_evaluations` (+ per-question JSONB, confidence, `prompt_version`), `evaluation_reviews` (overrides with reason), `real_interview_outcomes`, `consents` (+ `recording`, `ai_processing` types), and from `11`: `products`, `prices`, `credit_ledger`, `credit_balances`, `orders`, `order_items`, `payment_attempts`, `payment_webhook_events`, `refunds`.

---

## 13. Build phases (each ends with a demo and your approval)

| Phase | Delivers | Done when |
|---|---|---|
| 0 | Foundations: `services/core-api`, `services/ai`, Docker dev environment (Postgres, Redis, MinIO), CI (lint, types, tests), schema migrations, seeders (staff auth moved to Phase 1, with student auth) | CI green; `docker compose up` gives a working stack; schema reviewed |
| 1 | Feature 1: student sign-in (OTP, Google), staff sign-in (email + password + MFA), consents, application profiles; web app wired to the API | §5.4 passes. **Built 2026-11-30** (see `13 §10`); real SMS needs a provider account |
| 2 | Feature 2 + admin part of Feature 7: question bank, templates, CSV import, review workflow, selection engine | §6.4 passes; **launch content loaded** (M-6) |
| 3 | Feature 3: sessions on the server, timers, recording upload, server transcription, playback, deletion, retention job | §7.4 passes on the device matrix |
| 4 | Feature 4: evaluation in `services/ai`, guardrails, golden set, admin review queue | §8.5 passes (human calibration may finish during beta) |
| 5 | Feature 5: dashboard, history, progress charts, debrief (if M-8) | §9 passes |
| 6 | Feature 6: products, ledger, payments, refunds, reconciliation | §10.4 passes; sandbox payment tests incl. tampering and replay |
| 7 | Rest of Feature 7 (students, analytics), load and security testing, beta with about 20 real applicants, launch checklist | Definition of Done (`00 §7`); beta feedback addressed |

### 13.1 Quality bar

No software is bug-free, but the release gate is strict. Each phase must pass its Definition of Done (`00 §7`): automated tests for every acceptance criterion above, authorisation tests, an e2e device matrix (Chrome, Edge, Safari macOS, Safari iOS, Chrome Android), load and security checks (`09`), and zero known high-severity bugs. Before charging money, a closed beta with real applicants runs full sessions, and we fix what they hit.

### 13.2 Success measures

- Completion rate of started sessions (target ≥ 85%).
- Average improvement from a student's 1st to 3rd session in the same category.
- Share of students who report their real interview outcome, and the pass rate among students who practised 3 or more times, compared with those who practised once. This is reported internally only, never as a guarantee.
- Free → paid conversion.

---

## 14. Decisions

| # | Decision | Outcome |
|---|---|---|
| M-1 | Target market, currency and payment gateway | **Decided:** Nepal, NPR, eSewa and Khalti. **2026-12-02:** eSewa only for now (test merchant first); Khalti later (`14 §1`) |
| M-2 | Prices | **Decided:** one free demo per student account; NPR 500 per interview after that |
| M-3 | Free allowance | **Decided 2026-11-30:** the 4-question warm-up *is* the free demo: one per account, Pre-CAS or UKVI, basic score and short summary. No other free interview |
| M-4 | Video retention period | **Decided 2026-11-30:** 90 days, configurable; early deletion by the student; scores and feedback kept separately; stated in the privacy policy and consent |
| M-5 | Server-side transcription provider | **Decided 2026-12-02 (provisional):** Deepgram Nova-3, behind an interface. Still confirm by testing 30 recorded answers from Nepali, Indian and Nigerian English speakers; word error rate ≤ 12% (`14 §1`) |
| M-6 | Real questions | **Decided:** use real published and reported questions; never label invented questions as asked; store source, URL, interview context, `reports_asked` and verification status; categories `pre_cas` / `ukvi` / `both`; five source classifications (§3.2); suitable-for-both never means asked-in-both; separate UKVI pool for finances, sponsors and immigration history; keep adding from counsellors and students. Target: 150 questions, at least 40% from published guidance or real reports |
| M-7 | Universities with university-specific mocks at launch | The 10 universities your students apply to most, each with a verified published format |
| M-8 | Real-interview debrief in the MVP | Yes, in Phase 5 (small, and the main source of fresh real questions) |
| M-9 | Score display | Readiness band first, number underneath |
| M-10 | Practice mode (review and re-record) | Available for all categories; real conditions is the default |
| M-11 | Credit expiry | 12 months from purchase |
| M-12 | Refunds | Credit refunded automatically for platform failures only. **Payments are non-refundable for now** (changed 2026-12-03; this replaces "cash refunds for unused credits within 7 days") |
| M-13 | Hosting region | UK or EU region (personal data of applicants to the UK; UK GDPR) |
