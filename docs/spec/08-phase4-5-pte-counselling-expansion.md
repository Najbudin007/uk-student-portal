# 08 — Phase 4 and 5: PTE, Counsellor Booking, Consultancy Portal, Analytics, Expansion

---

## Phase 4A — PTE Academic engine

Shares the exam framework from `07 §2` (`exam_family = 'pte'`). Flag `phase4.pte`.

### Task types (configured in `exam_task_types`)
Speaking & Writing: Read Aloud, Repeat Sentence, Describe Image, Re-tell Lecture, Answer Short Question, Summarize Group Discussion, Respond to a Situation, Summarize Written Text, Write Essay.
Reading: Reading & Writing Fill in the Blanks, Multiple Choice (single/multiple), Re-order Paragraphs, Fill in the Blanks.
Listening: Summarize Spoken Text, Multiple Choice, Fill in the Blanks, Highlight Correct Summary, Select Missing Word, Highlight Incorrect Words, Write from Dictation.
(The task list is data, not code, so format updates do not require deploys.)

### User stories
| ID | Story |
|---|---|
| PTE-1 | Practise any task type with timing that mirrors the real test |
| PTE-2 | Get AI scoring for speaking tasks (content, oral fluency, pronunciation) and writing tasks (content, form, grammar, vocabulary, spelling, development/structure) |
| PTE-3 | Auto-scoring for objective tasks including partial credit rules |
| PTE-4 | Full mock test with an estimated overall (10–90) and communicative skill scores |
| PTE-5 | See which tasks contribute most to my weak skill and get targeted drills |

### Scoring
- Partial-credit rules per task type in `scoring_rubrics.criteria` (e.g. Re-order Paragraphs adjacent pairs; Highlight Incorrect Words +1/−1, floor 0).
- Speaking: STT + pronunciation assessment + fluency features (rate, hesitations, repetitions) + LLM content score.
- Score contribution matrix (task → skill weights) stored in rubric config.
- Quality targets: MAE ≤ 5 points overall vs calibration set of ≥ 100 scored mocks.

### API
Same endpoints as IELTS with `family=pte`: `/api/v1/exams/pte/*`, `/api/v1/exam-attempts/*`, `/api/v1/me/exam-progress?family=pte`.

### Acceptance
Partial-credit table tests per task; timers per task enforced; recording auto-stops at task limit; estimated scores labelled unofficial.

---

## Phase 4B — Professional counselling and booking

Flag `phase4.booking`.

### User stories (student)
| ID | Story |
|---|---|
| BK-1 | Browse counsellors (independent or from approved consultancies) filtered by specialisation, destination, language, price, online/in-person, rating, next availability |
| BK-2 | View a counsellor profile: bio, experience, specialisations, services with price/duration, reviews, availability calendar in my timezone |
| BK-3 | Select a service and slot; slot is held for 10 minutes while I pay |
| BK-4 | Pay securely (Stripe; local methods via provider where available) and receive confirmation by email + calendar invite (.ics) + meeting link for online |
| BK-5 | Choose what profile data to share with the counsellor (consent) |
| BK-6 | Reschedule (up to 2 times, ≥ 24 h before, configurable) and cancel per policy with automatic refund calculation |
| BK-7 | Get reminders 24 h and 1 h before |
| BK-8 | Leave a review after completion; raise a dispute within 7 days |

### User stories (counsellor)
Set weekly availability and time off; see and manage bookings; mark completed/no-show; add session notes (private to counsellor + student if shared); view earnings (Phase 5 payouts).

### Booking flow and concurrency
1. `GET /api/v1/counsellors/{id}/slots?from=&to=&service_id=` → computed from availability − time off − existing bookings − holds; cached 30 s per counsellor; returned in student tz.
2. `POST /api/v1/bookings/holds {counsellor_id, service_id, starts_at}` → Redis `SET NX` lock `slot:{counsellor}:{start}` TTL 600 s + `booking_slot_holds` row. Conflict → 409 `slot_unavailable`.
3. `POST /api/v1/bookings {hold_id, notes?, share_consent?}` (Idempotency-Key) → booking `pending_payment` + PaymentIntent; DB exclusion constraint prevents double booking even if Redis fails.
4. Webhook `payment_intent.succeeded` → `confirmed`, release hold, send notifications, create meeting link (provider integration: Google Meet/Zoom/Daily via adapter).
5. Hold expiry job releases unpaid holds; booking → cancelled.

### API
```
GET  /api/v1/counsellors?filter[...]  ; GET /api/v1/counsellors/{id}
GET  /api/v1/counsellors/{id}/slots
POST /api/v1/bookings/holds ; DELETE /api/v1/bookings/holds/{id}
POST /api/v1/bookings ; GET /api/v1/bookings ; GET /api/v1/bookings/{id}
POST /api/v1/bookings/{id}/reschedule {new_hold_id}
POST /api/v1/bookings/{id}/cancel {reason}
POST /api/v1/bookings/{id}/review {rating, body}
POST /api/v1/bookings/{id}/dispute {reason}
POST /api/v1/webhooks/stripe           (signature verified, idempotent via payment_webhook_events)
Counsellor: GET/PUT /api/v1/counsellor/availability ; GET /api/v1/counsellor/bookings ; POST /api/v1/counsellor/bookings/{id}/complete|no-show
```

### Acceptance
1. 500 concurrent attempts to book the same slot → exactly one confirmed booking (load test).
2. Cancellation refund matches policy for boundary times (23h59m vs 24h01m) in student and counsellor timezones, incl. DST changes.
3. Webhook replay doesn't double-confirm or double-refund.
4. Only approved, active counsellors (and, if attached, approved consultancies) are bookable.
5. Student data visible to the counsellor is limited to the consent scope.

---

## Phase 5 — Consultancy portal, advanced AI plans, analytics, expansion

### 5.1 Consultancy portal (`apps/partner`)
- Roles `consultancy_admin`, `consultancy_staff`, `counsellor` scoped by `consultancy_id`.
- Features: profile edits (go to admin review queue if they touch approval-relevant fields), counsellors, services, availability, leads inbox (status pipeline), bookings, reviews, performance (impressions, leads, bookings, conversion), invoices for sponsored placements.
- **Cannot**: change status, priority, weight, sponsored settings, or see students without consent.
- Tenancy enforced via `ConsultancyTenantScope`; dataset tests for cross-tenant access.

### 5.2 Advanced AI study plans
- Weekly plan generator combining shortlist deadlines, English gaps, interview readiness and booking suggestions; calendar export; adaptive based on progress.
- Uses only verified deadlines; estimates labelled.

### 5.3 Analytics
- Warehouse + dashboards (Metabase/Superset on the warehouse, embedded in admin).
- Cohorts, funnels, AI cost per active user, score improvement over time, data freshness KPIs.

### 5.4 International expansion (AU, CA, NZ)
Checklist per new destination (no code changes in shared engines expected):
1. `countries.status` → `coming_soon` then `active`; `destination_settings` (intake months, staleness, supported tests, living cost guidance).
2. Regions/cities seed; university/course data import and verification to ≥ 90% verified.
3. Destination-specific `interview_types` (e.g. AU Genuine Student assessment practice, CA study-permit interview practice) and knowledge docs.
4. Consultancy destinations configured; recommendation rules scoped by `country_id`.
5. Currency display + optional conversion (rates table with source and timestamp; converted values always labelled "approximate").
6. Legal/disclaimer review per destination.
7. Full module DoD (tests, load, security) rerun for destination-specific endpoints.

### 5.5 Mobile apps
React Native + Expo; feature parity order: auth → search/detail/shortlist → practice drills → interviews (voice) → bookings. Push notifications via Expo/FCM/APNs; offline cache of shortlist and downloaded practice sets.
