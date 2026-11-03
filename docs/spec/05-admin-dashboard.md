# 05 — Admin Dashboard (apps/admin)

The admin dashboard is a first-class application. Phase 1 ships **sections 1–6** (shell, universities, courses, facts, imports, verification, data reports, users, roles, countries). Later sections are specified here so the shell, navigation and permissions are designed once.

Base API path for admin: `/api/v1/admin/*`, guard `admin`, MFA required. Every write is audit-logged (`audit_logs`) with before/after.

---

## 1. Shell

- Left nav grouped: **Directory** (Universities, Courses, Accommodation, Scholarships, Imports, Verification queue, Data reports) · **Consultancies** · **Counsellors** · **Bookings** · **Recommendations** · **Exams** · **Interviews** · **AI** · **Users** · **Analytics** · **Settings** (Countries, Destination settings, Roles, Feature flags, Audit log).
- Nav items hidden when the user lacks the permission (and the API still enforces it).
- Global search (Cmd+K) across universities, courses, consultancies, users (by email).
- Every list: server-side pagination, column sort, saved filters, CSV export (permission-gated, async for > 5k rows).
- Every form: draft autosave (local), optimistic concurrency via `updated_at` (`If-Match` header; 409 on conflict with "reload and merge" dialog).
- Country switcher at top (only active destinations; GB in Phase 1); lists filter by selected country.

## 2. University management (Phase 1)

### User stories
| ID | Story |
|---|---|
| ADM-U1 | As a data manager, I create a university with name, type, country, city, website, overview, logo |
| ADM-U2 | I add campuses with address, postcode and coordinates (geocode button) |
| ADM-U3 | I add rankings, each with publisher, year and source URL |
| ADM-U4 | I attach source documents (URL + optional snapshot upload) |
| ADM-U5 | I move a university through draft → in_review → published → archived |
| ADM-U6 | I see a completeness score and a list of missing items before publishing |
| ADM-U7 | I see the change history of any record |

### API
```
GET/POST        /api/v1/admin/universities
GET/PATCH/DELETE /api/v1/admin/universities/{id}
POST            /api/v1/admin/universities/{id}/transition   {to: in_review|published|archived, note?}
GET/POST        /api/v1/admin/universities/{id}/campuses ; PATCH/DELETE /campuses/{id}
GET/POST        /api/v1/admin/universities/{id}/rankings ; PATCH/DELETE /rankings/{id}
GET/POST        /api/v1/admin/universities/{id}/sources  ; DELETE /sources/{id}
GET             /api/v1/admin/universities/{id}/history
POST            /api/v1/admin/uploads/presign {purpose, content_type, size}  → signed PUT URL
```

### Publish rules (validated in `PublishUniversityAction`)
- Requires: name, type, country active or `coming_soon`, website_url, ≥1 campus with city, overview ≥ 100 chars, logo.
- Publishing triggers: search-index rebuild for its courses, ISR revalidation, `search:ver` bump.
- Archiving a university archives none of its courses automatically but hides them (query requires published university); warns with count.

## 3. Course management (Phase 1)

### User stories
| ID | Story |
|---|---|
| ADM-C1 | I create a course under a university/campus: title, award, level, mode, duration, subjects, URL, summary, modules |
| ADM-C2 | I add intakes with month/year, start date and deadlines, each with provenance |
| ADM-C3 | I add fees by type and period, with currency, academic year, effective dates and provenance |
| ADM-C4 | I add English requirements per test with overall and component minimums, with provenance |
| ADM-C5 | I add academic requirements, generic and per source country, with normalised grade |
| ADM-C6 | I clone a course (e.g. full-time → part-time) or roll fees/intakes forward to the next academic year as drafts |
| ADM-C7 | I bulk-edit fees for many courses (e.g. +3% next year) producing draft rows for review |
| ADM-C8 | I see a side-by-side preview of the public course page before publishing |

### API
```
GET/POST   /api/v1/admin/courses?filter[university]=&filter[status]=&filter[stale]=true&q=
GET/PATCH/DELETE /api/v1/admin/courses/{id}
POST       /api/v1/admin/courses/{id}/transition
POST       /api/v1/admin/courses/{id}/clone   {overrides}
GET/POST   /api/v1/admin/courses/{id}/intakes        ; PATCH/DELETE /intakes/{id}
GET/POST   /api/v1/admin/courses/{id}/fees           ; PATCH/DELETE /fees/{id}
GET/POST   /api/v1/admin/courses/{id}/requirements   ; PATCH/DELETE /requirements/{id}
POST       /api/v1/admin/courses/rollover  {course_ids[], from_year:"2027/28", to_year:"2028/29", include:[fees,intakes,requirements], fee_uplift_pct?}
GET        /api/v1/admin/courses/{id}/preview
```

### Validation rules
- Every fact row: `source_url` (https URL), `academic_year` format `YYYY/YY`, `effective_to >= effective_from`.
- Fees: `amount_minor >= 0`; only one active `tuition_international` per (course, intake or null, academic_year, period).
- English: IELTS 0–9 step 0.5; PTE 10–90 integer; components keys ∈ {speaking, writing, reading, listening}; overall ≥ max component is NOT required (universities sometimes set higher components) but warn if component > overall.
- Intakes: `application_deadline <= start_date`; unique (course, year, month).
- Publishing a course requires: published university, ≥1 intake, ≥1 `tuition_international` fee, ≥1 English requirement OR explicit `english_not_required` flag with source.

## 4. Accommodation and scholarships (Phase 1)

```
GET/POST /api/v1/admin/universities/{id}/accommodation ; PATCH/DELETE /accommodation/{id}
GET/POST /api/v1/admin/accommodation/{id}/costs ; PATCH/DELETE /costs/{id}
GET/POST /api/v1/admin/universities/{id}/scholarships ; PATCH/DELETE /scholarships/{id}
POST     /api/v1/admin/scholarships/{id}/courses  {course_ids[]}   (attach/detach)
```
Updating `accommodation_options` recomputes `universities.has_accommodation` and reindexes courses.

## 5. Data import pipeline (Phase 1)

University data at scale cannot be typed in by hand. Imports are CSV/XLSX with a downloadable template per type.

### Flow
1. **Upload** (`POST /api/v1/admin/imports` with `type` and presigned file key) → `data_imports.status=uploaded`.
2. **Validate (dry run)** job: parse, validate each row with the same rules as the API, resolve references (university by `ukprn` or slug; course by `external_ref` or `university_slug + course_slug`; city/region by slug). Produce per-row errors and a diff summary: `{create: n, update: n, unchanged: n, errors: n}`. Status `validated` or `failed`.
3. **Review**: UI shows the summary, row errors (downloadable CSV), and a sample of diffs.
4. **Apply** (`POST /imports/{id}/apply`, permission `data_imports.apply`): in chunks of 500 rows inside transactions; creates rows as `draft` (universities/courses) or with `verification_status='unverified'` (facts) unless the importer ticks "Mark as verified" (requires `data_verification.verify` and a `verified_source_url` column in each row).
5. **Rollback** (`POST /imports/{id}/rollback`) within 7 days: reverts created/updated rows using stored before-images.

### Templates (columns)
- `courses.csv`: `university_slug, campus_name, external_ref, title, award, degree_level, study_mode, duration_months, subjects (pipe-sep slugs), course_url, summary, has_placement, placement_duration_months, ucas_code`
- `fees.csv`: `course_external_ref, intake_year?, intake_month?, fee_type, period, amount (decimal, converted to minor), currency, academic_year, effective_from, effective_to, source_url, notes`
- `requirements.csv`: `course_external_ref, kind, english_test, min_overall, speaking, writing, reading, listening, qualification_code, source_country_iso2, min_grade_text, min_grade_normalised, description, is_mandatory, academic_year, source_url`
- `intakes.csv`, `accommodation.csv`, `accommodation_costs.csv`, `scholarships.csv`, `universities.csv` analogous.

### Acceptance criteria
1. A 20,000-row fees CSV validates in < 2 min and applies in < 5 min on staging.
2. Invalid rows never partially apply; valid rows apply even if other rows fail (unless "all or nothing" is ticked).
3. Re-uploading the same file results in `unchanged = total`.
4. Rollback restores exact prior values (tested by checksum of affected rows).

## 6. Verification workflow (Phase 1)

Goal: every fact a student sees has a recent, human-confirmed source.

- **Verification queue** (`GET /api/v1/admin/verification-queue?filter[status]=unverified|stale|disputed&filter[university]=&sort=oldest`) lists fact rows needing attention, grouped by university and course.
- Actions per row or bulk:
  - **Verify** → sets `verification_status='verified'`, `verified_at=now()`, `verified_by`. Requires `source_url` reachable (HEAD check job, warns if 4xx/5xx).
  - **Update and verify** → inline edit then verify (creates audit entry with before/after).
  - **Mark disputed** with note.
- **Staleness job** (nightly): rows with `verified_at < now() - staleness_days` → `stale`; notify data managers with a digest.
- **Source change detection** (weekly): for each `university_sources` with a snapshot, fetch the URL, compare `content_hash`; on change, flag the related facts as `disputed` → "Source page changed, please re-verify". Respect robots.txt, 1 req/sec per domain, identify with a generic bot User-Agent.
- **Change requests**: if `destination_settings.features.require_review_for_published_fact_edits` is true, edits to published facts by non-super-admins create `data_change_requests` and need another data manager to approve (four-eyes).
- **Data reports from students**: queue at `/admin/data-reports`; resolve with outcome (`fixed`, `no_change`, `duplicate`) and optional reply email.

### Dashboard widgets (Directory home)
Published universities/courses count; % facts verified; stale facts count; disputed count; open data reports; imports in progress; courses missing English requirement; courses missing tuition.

## 7. Users and roles (Phase 1)

```
GET  /api/v1/admin/users?filter[type]=&filter[status]=&q=
GET  /api/v1/admin/users/{id}
POST /api/v1/admin/users/{id}/suspend {reason} ; /unsuspend
POST /api/v1/admin/users/{id}/impersonate {reason}   → read-only token, 30 min, banner, audit
POST /api/v1/admin/staff  {email, first_name, last_name, roles[]}   → invite email, MFA enrolment on first login
PATCH /api/v1/admin/staff/{id}/roles {roles[]}
GET  /api/v1/admin/audit-logs?filter[actor]=&filter[subject_type]=&filter[action]=&from=&to=
```

## 8. Countries and destination settings (Phase 1)

```
GET/PATCH /api/v1/admin/countries/{iso2}           {status, is_destination, display_order}
GET/PUT   /api/v1/admin/countries/{iso2}/destination-settings
```
- Changing a country to `active` requires: destination_settings row, ≥1 published university, super_admin, and a confirmation dialog. Audit logged.

---

## 9. Consultancy management (Phase 2)

User stories: add/edit profiles; approve, suspend, deactivate, reject (with reason and documents); define destination countries, services, specializations, supported degree levels, offices and operating regions; enable online counselling and booking; set recommendation priority (1–10), weight and display order; configure sponsored placements with disclosure text and date range; view leads, bookings, conversion and performance.

```
GET/POST /api/v1/admin/consultancies ; GET/PATCH/DELETE /{id}
POST /api/v1/admin/consultancies/{id}/transition {to: approved|suspended|deactivated|rejected, reason, documents?}
PUT  /api/v1/admin/consultancies/{id}/destinations {country_ids[]}
PUT  /api/v1/admin/consultancies/{id}/services {services:[{code, description}]}
PUT  /api/v1/admin/consultancies/{id}/specializations {subject_ids[]}
PUT  /api/v1/admin/consultancies/{id}/student-categories {degree_levels[]}
GET/POST /api/v1/admin/consultancies/{id}/offices ; PATCH/DELETE
PUT  /api/v1/admin/consultancies/{id}/recommendation {priority, weight, display_order}
GET/POST /api/v1/admin/sponsored-placements ; PATCH/DELETE /{id}
GET  /api/v1/admin/consultancies/{id}/performance?from=&to=   → impressions, clicks, leads, bookings, conversion, revenue
GET  /api/v1/admin/leads?filter[consultancy]=&filter[status]=
```
Acceptance:
- Suspending an approved consultancy removes it from all recommendation results within 60 s (cache bust) and from public listings immediately; existing confirmed bookings remain and are flagged for support review.
- Approval requires: registration number, ≥1 destination, ≥1 service, ≥1 office, approval documents uploaded. Transition stored in `consultancy_approvals`.
- Sponsored placement cannot be saved without disclosure text; overlapping placements for the same slot are allowed but capped at 2 per slot per context.

## 10. Counsellor management (Phase 2 catalogue, Phase 4 booking)

```
GET/POST /api/v1/admin/counsellors ; GET/PATCH/DELETE /{id}
POST /api/v1/admin/counsellors/{id}/transition
PUT  /api/v1/admin/counsellors/{id}/specializations
GET/PUT /api/v1/admin/counsellors/{id}/availability
GET/POST /api/v1/admin/counsellors/{id}/services
```

## 11. Recommendation settings (Phase 2)

```
GET/POST /api/v1/admin/recommendation-rules ; PATCH/DELETE /{id}
POST /api/v1/admin/recommendation-rules/simulate {scope, student_profile}  → ranked output with per-rule contributions (no logs written)
GET  /api/v1/admin/recommendation-logs?filter[user]=&filter[scope]=&from=&to= ; GET /{id}
```
Rules editor: condition builder UI over the DSL in `06 §3`; versioned; simulate before activating.

## 12. Booking management (Phase 4)

List/filter bookings, view timeline (`booking_events`), cancel on behalf, reschedule, issue refunds (finance_admin), resolve disputes, moderate reviews.
```
GET /api/v1/admin/bookings ; GET /{id}
POST /api/v1/admin/bookings/{id}/cancel {reason, refund_pct}
POST /api/v1/admin/bookings/{id}/refund {amount_minor, reason}   (Idempotency-Key)
GET/PATCH /api/v1/admin/disputes/{id}
GET/PATCH /api/v1/admin/reviews/{id}  {status: approved|rejected}
```

## 13. AI configuration (Phase 2+)

- Model per feature (`ai_model_configs`), with fallback.
- Prompt versions (`ai_prompts`): edit, diff, test against saved fixtures, activate; rollback one click.
- Policies (`ai_policies`): e.g. `no_outcome_guarantee` banned-phrase lists, `max_tokens_per_user_per_day`.
- AI logs and cost: per feature/day/model; per-user top spenders; anomaly alerts.

## 14. Exam management (Phase 3–4)

Formats and task types; question banks with draft/review/publish; asset upload (audio/images) with transcripts; rubric versions; mock test builder (drag questions into sections, timing preview); item analytics (difficulty, discrimination, average score); human re-score queue for flagged AI evaluations.

## 15. Interview content (Phase 3)

Interview types per country; question templates by category; knowledge docs (official guidance) with source and verification date, chunked and embedded on publish; rubric editor; session review (view transcripts of sessions that students flagged or that triggered red-flags, with consent).

## 16. Analytics (Phase 5, basic counters from Phase 1)

Users (signups, DAU/MAU, activation), directory (searches, zero-result queries, top filters, top viewed courses), shortlist conversion, consultancy funnel (impressions → profile views → leads → bookings), bookings and revenue, AI usage and cost per feature, exam/interview engagement and score improvements. Event pipeline: core-api emits domain events to an `analytics_events` stream (Redis Streams → warehouse, e.g. BigQuery/ClickHouse) to keep OLTP clean.
