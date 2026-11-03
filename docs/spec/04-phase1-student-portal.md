# 04 — Phase 1: Student Portal (Accounts, UK University Directory, Search, Shortlist, Detail Pages)

**This is the first module to build and the most detailed file in the spec.** Depends on `01`, `02`, `03`.

Phase 1 goal: a student can sign up, search UK courses with combined filters, open university and course detail pages showing verified facts with provenance, compare up to four courses, and keep a shortlist. Admins (see `05`) can load and verify the data that powers it.

Feature flags: `phase1.directory` (public browsing), `phase1.accounts`, `phase1.shortlist`, `phase1.compare`, `phase1.saved_search`.

---

## 1. Personas

| Persona | Need |
|---|---|
| **Asha**, 22, Nepal, BSc CSIT 72%, IELTS 6.5, budget £18k | Find affordable MSc Data Science courses in England with September intake she qualifies for |
| **Tunde**, 18, Nigeria, WAEC, wants Foundation → BSc Business | Understand foundation routes and total cost including accommodation |
| **Priya**, 26, India, 3 yrs work experience, wants MBA in London or Manchester | Compare MBA fees, intakes and English requirements side by side |
| **Data manager Sam** | Keep fees/requirements correct and show students when they were last checked |

## 2. Information architecture (apps/web)

```
/                                  Landing: hero search bar, popular subjects, cities, how it works
/courses                           Search results (course-centric) — primary search page
/universities                      University list (university-centric) with filters
/universities/[uniSlug]            University detail
/universities/[uniSlug]/courses/[courseSlug]   Course detail
/compare?c=pubId1,pubId2,...       Compare (≤4 courses)
/auth/sign-in  /auth/verify-code  /auth/finish  /auth/google/callback
/dashboard                         Student home (auth)
/shortlist                         Shortlist(s) (auth)
/saved-searches                    (auth)
/account                           Account settings, sign-in methods (phone, Google), sessions, delete account, data export
/report?subject=...                Report incorrect information (modal)
```

Global header: logo, search box (course or university), "Universities", "Courses", "Compare (n)", auth buttons / avatar. Footer: legal, disclaimer, "How we verify data".

---

## 3. Module 1.1 — Student accounts (phone OTP + Google OAuth2)

Students sign in **two ways only**: (a) mobile number + one-time passcode (OTP) by SMS, with WhatsApp as an optional fallback channel, or (b) Google OAuth2. There are **no student passwords**. Sign-up and log-in are the same flow: if the verified phone or Google account doesn't match an existing user, a new student account is created. Staff (admin app) keep email + password + mandatory MFA (`03 §5`).

### 3.1 User stories

| ID | Story | Priority |
|---|---|---|
| ACC-1 | As a visitor, I enter my mobile number (country code picker defaulting from my IP), receive a 6-digit OTP, enter it, and I'm signed in. If I'm new, my account is created | Must |
| ACC-2 | As a new user signing up by phone, after OTP I'm asked only for first name, last name, country of residence and terms acceptance (email optional) | Must |
| ACC-3 | As a visitor, I can tap "Continue with Google" and be signed in; if I'm new, my name and email are prefilled and I only confirm country and terms | Must |
| ACC-4 | As a user, I stay signed in on my device (rotating refresh token) and can sign out of one or all devices | Must |
| ACC-5 | As a user, I can resend the OTP after a 30-second countdown, or switch to WhatsApp delivery where enabled | Must |
| ACC-6 | As a user who signed up with Google, I can add and verify a phone number (and vice versa: phone users can link Google), so I can use either method later | Must |
| ACC-7 | As a user, I can change my phone number by verifying the new number with an OTP (and confirming with an OTP to the old number or a Google re-auth if I still have access) | Must |
| ACC-8 | As a user, I can edit my name, country of residence, timezone and optional email (verified by link) | Must |
| ACC-9 | As a user, I can see and revoke my active sessions | Should |
| ACC-10 | As a user, I can download my data and delete my account (UK GDPR) | Must |
| ACC-11 | As a guest who shortlisted courses, my guest shortlist is merged into my account when I sign in | Should |
| ACC-12 | As a user, I can set basic study preferences and English scores that pre-fill search filters | Should |
| ACC-13 | As a user who lost access to my phone and has no Google link, I can request account recovery through support (identity check, audit-logged) | Should |

### 3.2 Flows

**Phone OTP**
```
[Enter phone] → POST /auth/otp/request {phone, channel:'sms'|'whatsapp', captcha_token?}
     → 202 {challenge_id, expires_in:300, resend_after:30, channel}
[Enter 6 digits] → POST /auth/otp/verify {challenge_id, code, device_name?, guest_token?}
     → existing user: 200 {user, tokens, is_new_user:false}
     → new user:      200 {signup_token (10 min), is_new_user:true}
[Complete profile] → POST /auth/signup/complete {signup_token, first_name, last_name, country_iso2, email?, accept_terms:true, marketing_opt_in?}
     → 201 {user, tokens}
```

**Google OAuth2** (Authorization Code + PKCE, `openid email profile` scopes; ID token verified server-side: signature via Google JWKS, `aud`, `iss`, `exp`, `email_verified=true`)
```
Web:    GET /auth/oauth/google/redirect?return_to=  → Google → GET /auth/oauth/google/callback?code&state
Mobile: POST /auth/oauth/google/token {id_token} (native Google Sign-In SDK)
     → existing link (social_accounts.provider_user_id): sign in
     → no link, verified Google email equals an existing user's verified email: link and sign in
     → otherwise: signup_token → /auth/signup/complete (name/email prefilled, phone optional)
```

### 3.3 API

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/api/v1/auth/otp/request` | public | `{phone (E.164), channel?, purpose:'login' \| 'link_phone' \| 'change_phone', captcha_token?}` | 202 `{challenge_id, expires_in, resend_after, channel}`. Same response whether or not the number is registered |
| POST | `/api/v1/auth/otp/verify` | public | `{challenge_id, code, device_name?, guest_token?}` | 200 tokens, or `signup_token` for new users |
| POST | `/api/v1/auth/otp/resend` | public | `{challenge_id, channel?}` | 202 (after `resend_after`) |
| POST | `/api/v1/auth/signup/complete` | signup_token | `{signup_token, first_name, last_name, country_iso2, email?, accept_terms, marketing_opt_in?}` | 201 `{user, tokens}` |
| GET | `/api/v1/auth/oauth/google/redirect` | public | `?return_to=` (allow-listed paths) | 302 |
| GET | `/api/v1/auth/oauth/google/callback` | public | `code, state` | 302 to web with session set |
| POST | `/api/v1/auth/oauth/google/token` | public | `{id_token}` (mobile) | 200 tokens / signup_token |
| POST | `/api/v1/auth/refresh` | refresh token | `{refresh_token}` | 200 new pair; reuse → 401 + token family revoked |
| POST | `/api/v1/auth/logout` | user | `{all_devices?}` | 204 |
| POST | `/api/v1/me/phone` | user | `{challenge_id, code}` (purpose `link_phone`/`change_phone`) | 200 |
| POST | `/api/v1/me/google/link` · `DELETE /api/v1/me/google` | user | – | 200 / 204 (unlink blocked if it's the only sign-in method) |
| POST | `/api/v1/me/email` · `/api/v1/me/email/verify` | user | `{email}` / signed link | 202 / 200 |
| GET | `/api/v1/me` | user | – | user + roles + flags + `sign_in_methods:["phone","google"]` |
| PATCH | `/api/v1/me` | user | `{first_name?, last_name?, country_iso2?, timezone?}` | 200 |
| GET / DELETE | `/api/v1/me/sessions` · `/{id}` | user | – | list / 204 |
| GET/PUT | `/api/v1/me/preferences` | user | `student_preferences` | 200 |
| GET/POST/DELETE | `/api/v1/me/test-scores` | user | `{test, overall, components, test_date?, is_official}` | 200/201/204 |
| POST | `/api/v1/me/export` | user | – | 202 |
| DELETE | `/api/v1/me` | user | `{challenge_id, code}` (fresh OTP) or recent Google re-auth (≤ 5 min) | 202 |

`user` resource:
```json
{ "id":"01JC...", "phone":"+97798XXXXXX12", "phone_verified":true, "email":"asha@example.com", "email_verified":true,
  "first_name":"Asha", "last_name":"Gurung", "country":{"iso2":"NP","name":"Nepal"}, "timezone":"Asia/Kathmandu",
  "sign_in_methods":["phone","google"], "roles":["student"], "flags":{"phase1.shortlist":true} }
```
(Phone is masked in the response except the last 2 digits; full number only on `GET /me/phone` for the owner.)

### 3.4 OTP rules

| Rule | Value |
|---|---|
| Code | 6 digits, CSPRNG, stored as HMAC-SHA256 (keyed, never plaintext), constant-time compare |
| Validity | 5 minutes; single use; a new request invalidates the previous challenge for that phone |
| Attempts | 5 wrong codes per challenge → challenge locked; 10 wrong codes per phone per hour → phone locked 1 h |
| Resend | after 30 s, then 60 s, then 120 s; max 5 sends per phone per hour and 10 per day |
| Per IP | 10 OTP requests per IP per hour; CAPTCHA (Turnstile) required after 3 requests from an IP in 10 min or when risk score is high |
| Abuse controls | Block premium-rate/VoIP ranges where the SMS provider flags them; per-country daily send budget with alert (SMS pumping / toll fraud protection); country allow-list in `destination_settings`/config (all `is_source` countries enabled by default) |
| Number validation | `libphonenumber` parse and normalise to E.164; reject invalid or non-mobile numbers |
| Delivery | Provider abstraction `App\Auth\Otp\OtpSender` with drivers: Twilio Verify (default), MessageBird/Bird, local aggregator (e.g. Sparrow SMS for Nepal) via config per country; WhatsApp channel via provider where enabled; failover to the secondary provider if the primary returns an error or no delivery receipt within 20 s |
| Message | "Your InterviewReady code is 123456. It expires in 5 minutes. Don't share it." + Web OTP / SMS Retriever suffix `@app.domain #123456` for auto-fill on Android/Chrome |
| Logging | Never log the code; log challenge id, phone hash, provider, status, cost |
| Test numbers | In non-production, numbers in `OTP_TEST_NUMBERS` accept fixed code `000000`; feature disabled in production by config assertion at boot |

### 3.5 Acceptance criteria

- **ACC-1 / ACC-2 (phone)**
  - Valid mobile number → 202 and an OTP sent; response identical for registered and unregistered numbers (no enumeration).
  - Correct code within 5 min → existing user signed in; new number → `signup_token`; completing signup creates `users` (`type=student`, `status=active`, `phone_verified_at` set), default shortlist, consents (terms, privacy), `student` role, and returns tokens.
  - Wrong code → 422 `otp_invalid` with `attempts_remaining`; 6th wrong attempt → 423 `otp_locked`.
  - Expired code → 422 `otp_expired`; reused code → 422 `otp_invalid`.
  - Invalid / landline number → 422 `phone_invalid`.
  - 6th send to one number within an hour → 429 with `retry_after`.
  - `signup_token` expires after 10 min → 401 `signup_expired`, UI returns to phone step.
- **ACC-3 (Google)**
  - Valid Google sign-in for a new user → `signup_token` with prefilled name/email (`email_verified_at` set from Google).
  - Google account with `email_verified=false` → 422 `google_email_unverified`.
  - Tampered `state` or PKCE verifier → 400; ID token with wrong `aud` → 401.
  - Google email matching an existing verified email → accounts linked, single user.
- **ACC-6 / ACC-7**: linking a phone already used by another account → 409 `phone_in_use`; changing a phone requires OTP on the new number plus OTP on the old number or Google re-auth; all other sessions revoked after a phone change; SMS notice sent to the old number.
- **ACC-4**: access token 15 min, refresh token 30 days rotating; reuse of an old refresh token revokes the whole family.
- **ACC-10**: export ZIP within 24 h; deletion requires fresh OTP or Google re-auth; PII erased after 30 days.
- **ACC-11**: guest shortlist (≤ 20 items in `localStorage`) merged on first sign-in; duplicates ignored.
- Unlinking Google when no verified phone exists → 422 `last_sign_in_method`.

### 3.6 UI notes

See `10-ui-ux.md §6.1` for the screen-by-screen design. Key points: one screen with phone input and a "Continue with Google" button above it; OTP screen with six auto-advancing boxes, paste support, `autocomplete="one-time-code"`, a visible countdown and "Change number"; a single short "Finish setting up" form for new users.

---

## 4. Module 1.2 — UK university directory (data model in use)

The data model is in `02 §4`. Phase 1 rules for what the student portal shows:

1. Only `universities.status='published'`, `courses.status='published'`, `country.status='active'`, `deleted_at IS NULL`.
2. Fact rows (fees, requirements, intakes, accommodation costs, scholarships) are shown if `verification_status IN ('verified','stale')`. `unverified` rows are hidden from students (admins see them). `disputed` rows are shown with a warning "Under review".
3. Each fact displays "Last verified {d MMM yyyy} · Source" (link to `source_url`, `rel="noopener nofollow"`). If `stale` (older than `destination_settings.staleness_days`), show amber "May be out of date, check with the university".
4. Academic year is always shown next to money ("£17,500 per year · 2027/28").
5. If the course has no course-level English requirement but the university has a general one, show it under "General guidance from the university" and exclude the course from English-score filters (treated as "unknown").

---

## 5. Module 1.3 — Search and filters

### 5.1 User stories

| ID | Story |
|---|---|
| SRCH-1 | As a student, I can search courses by keyword (course title, subject, university) |
| SRCH-2 | I can filter by location: region (England/Scotland/Wales/NI + sub-regions) and city |
| SRCH-3 | I can filter by annual international tuition range |
| SRCH-4 | I can filter by university (name, type) and see ranking where sourced |
| SRCH-5 | I can filter by course subject and degree level |
| SRCH-6 | I can filter by intake month (and year) |
| SRCH-7 | I can filter by accommodation availability and type |
| SRCH-8 | I can filter by my IELTS overall and component scores ("requirements within my ability") |
| SRCH-9 | I can filter by my PTE overall and component scores |
| SRCH-10 | I can filter by academic requirement (my qualification and grade) |
| SRCH-11 | I can filter to courses with scholarships |
| SRCH-12 | I can filter by study mode (full-time / part-time / distance / blended) |
| SRCH-13 | I can combine all filters, and the result counts per facet update to reflect other active filters |
| SRCH-14 | I can sort by relevance, tuition low→high, high→low, application deadline soonest, university name, ranking |
| SRCH-15 | My search is encoded in the URL so I can share and bookmark it |
| SRCH-16 | As a logged-in user, I can save a search and optionally get notified of new matching courses |
| SRCH-17 | I can toggle "Use my profile" to apply my saved preferences and test scores as filters |
| SRCH-18 | I can switch to university view (group results by university) |
| SRCH-19 | I can type and get autocomplete suggestions (courses, subjects, universities, cities) |

### 5.2 Canonical example (must be an e2e test)

> "Find universities in Manchester offering MSc Computer Science, with annual tuition below £18,000, September intake, accommodation options, and IELTS requirements within my current ability (6.5 overall, 6.0 in each band)."

```
GET /api/v1/search/courses
  ?q=computer+science
  &filter[city]=manchester
  &filter[degree_level]=postgraduate_taught
  &filter[award]=MSc
  &filter[tuition_max]=1800000
  &filter[currency]=GBP
  &filter[intake_month]=9
  &filter[has_accommodation]=true
  &filter[ielts_overall]=6.5
  &filter[ielts_components]=speaking:6.0,writing:6.0,reading:6.0,listening:6.0
  &sort=tuition_asc
```

### 5.3 Filter specification

| Param | Type | Semantics |
|---|---|---|
| `q` | string ≤ 120 | FTS over `search_vector` (`websearch_to_tsquery('english', q)`), plus trigram fallback on `course_title`/`university_name` when FTS returns 0 |
| `filter[country]` | iso2 | Default `GB`. Must be an active destination else 422 |
| `filter[region]` | slug[] | Match if `region_ids && :ids` (includes children: expanding a nation includes its sub-regions) |
| `filter[city]` | slug[] | `city_ids && :ids` |
| `filter[university]` | slug[] | `university_id IN` |
| `filter[university_type]` | enum[] | |
| `filter[subject]` | slug[] | Expand to descendants; `subject_ids && :ids` |
| `filter[degree_level]` | enum[] | |
| `filter[award]` | string[] | Exact match, case-insensitive |
| `filter[study_mode]` | enum[] | |
| `filter[tuition_min]`, `filter[tuition_max]` | int (minor units) | On `tuition_intl_per_year_minor`. Courses with NULL tuition are **excluded** when either bound is set, and counted in a facet `tuition_unknown` |
| `filter[currency]` | ISO 4217 | Phase 1: GBP only. Other values → 422 `currency_not_supported` (conversion is Phase 5) |
| `filter[intake_month]` | int[] 1–12 | |
| `filter[intake_year]` | int | Default: current and next two years |
| `filter[deadline_after]` | date | Only intakes whose `application_deadline >= date` (default: today) or NULL deadline |
| `filter[has_accommodation]` | bool | |
| `filter[accommodation_type]` | enum[] | `accommodation_types && :types` |
| `filter[accommodation_max_weekly]` | int minor | `min_accommodation_weekly_minor <= x` |
| `filter[ielts_overall]` | 0–9 step 0.5 | Course matches if `ielts_overall IS NOT NULL AND ielts_overall <= x` |
| `filter[ielts_components]` | `skill:score,...` | Course matches if every required component ≤ the student's component. If `ielts_components` is NULL on the course, use `ielts_min_component <= min(student components)` |
| `filter[pte_overall]`, `filter[pte_components]` | 10–90 | Same semantics on PTE columns |
| `filter[english_unknown]` | `include` \| `exclude` | Default `exclude` when an English filter is set. If `include`, courses with no course-level requirement are returned with `english_status:"unknown"` |
| `filter[qualification]` + `filter[grade]` | id + number | Compare normalised grade to `min_grade_normalised` (see §5.6); only when student nationality equivalence exists, otherwise status "unknown" |
| `filter[has_scholarship]` | bool | |
| `filter[has_placement]` | bool | |
| `filter[duration_max_months]` | int | |
| `filter[verified_only]` | bool | `facts_verified = true` |
| `filter[ranking_max]` | int | `ranking_best <= x` (overall ranking from a configured publisher) |
| `sort` | enum | `relevance` (default when q set), `tuition_asc` (default otherwise), `tuition_desc`, `deadline_asc`, `name_asc`, `ranking_asc` |
| `group_by` | `course` \| `university` | default `course` |
| `page`, `per_page` | int | per_page ≤ 50, default 20; page ≤ 50 |

Validation: unknown filter keys → 422 `unknown_filter` (prevents cache-busting abuse). Values normalised and sorted before hashing the cache key.

### 5.4 Response

```json
{
  "data": [
    {
      "course": {
        "id": "01JCB3...", "slug": "msc-computer-science", "title": "Computer Science", "award": "MSc",
        "degree_level": "postgraduate_taught", "study_mode": "full_time", "duration_months": 12, "has_placement": false
      },
      "university": { "slug": "university-of-example-manchester", "name": "University of Example", "type": "public", "logo_url": "https://cdn.../logo.png", "ranking": {"publisher":"CUG","year":2026,"rank":34} },
      "location": { "city": "Manchester", "region": "North West England" },
      "intake": { "id": "01JCB4...", "month": 9, "year": 2027, "application_deadline": "2027-06-30" },
      "tuition": { "amount_minor": 1750000, "currency": "GBP", "period": "per_year", "basis": "per_year", "academic_year": "2027/28", "verified_at": "2026-10-12T09:00:00Z", "verification_status": "verified" },
      "english": { "ielts": {"overall": 6.5, "min_component": 6.0}, "pte": {"overall": 58, "min_component": 51}, "student_status": "meets" },
      "accommodation": { "available": true, "from_weekly_minor": 16500, "currency": "GBP" },
      "has_scholarship": true,
      "facts_verified": true,
      "oldest_verified_at": "2026-09-01T00:00:00Z",
      "in_shortlist": false
    }
  ],
  "facets": {
    "region": [{"slug":"north-west-england","label":"North West England","count":42}],
    "city": [{"slug":"manchester","label":"Manchester","count":31}],
    "degree_level": [{"value":"postgraduate_taught","count":120}],
    "intake_month": [{"value":1,"count":40},{"value":9,"count":118}],
    "university_type": [...], "study_mode": [...], "subject": [...],
    "tuition": {"min": 1150000, "max": 3800000, "histogram": [{"from":1000000,"to":1500000,"count":12}], "unknown": 3},
    "has_accommodation": {"true": 98, "false": 22},
    "has_scholarship": {"true": 60, "false": 60},
    "english_unknown": 5
  },
  "meta": { "page": 1, "per_page": 20, "total": 31, "took_ms": 42, "applied_filters": {...}, "disclaimer_key": "search_results_v1" }
}
```
- `english.student_status`: `meets` | `gap` | `unknown` | `not_provided` (only when the student supplied scores).
- `in_shortlist` only when authenticated (computed with one extra query against the user's shortlist IDs, cached per user 60 s).
- **Facets** use "disjunctive faceting": each facet's counts are computed with all other active filters applied but not its own, so users can multi-select within a facet.

### 5.5 Implementation

- `SearchController@courses` → `CourseSearchRequest` (validation) → `CourseSearchQuery` (builds SQL on `course_search_index`) → `CourseSearchResource`.
- Interface `App\Search\Contracts\CourseSearch` with `PostgresCourseSearch` implementation; swappable later.
- Facets computed in **one round trip** using `GROUPING SETS` or parallel queries on the read replica; cached separately from results.
- Cache key: `search:v{ver}:` + sha1(normalised params) (+ user-independent only; per-user bits like `in_shortlist` and `student_status` are merged after cache read).
- `search_logs` written asynchronously (queue) with anonymised session hash.
- Autocomplete: `GET /api/v1/search/suggest?q=man` → top 8 across types using `pg_trgm` on a small `search_suggestions` materialised view (universities, cities, subjects, popular course titles); cached 10 min; debounce 200 ms client side; min 2 chars.

University-centric listing:
```
GET /api/v1/universities?filter[region]=...&filter[city]=...&filter[type]=...&filter[has_accommodation]=true&q=&sort=name_asc|ranking_asc
```
returns `{slug, name, type, logo_url, city, region, course_count, tuition_range, intake_months, has_accommodation, ranking}`.

### 5.6 Academic requirement matching (Phase 1 lite)

- `qualifications.grading_scheme` defines how to normalise to 0–100.
- `course_requirements` of kind `academic` with `source_country_id = student's nationality` and `min_grade_normalised` set → compare.
- If no country-specific row exists, status is `unknown`. Never infer from UK 2:1 alone in Phase 1. (Phase 2 adds an admin-maintained equivalency table.)

### 5.7 Acceptance criteria (search)

1. The canonical example (§5.2) on seeded data returns exactly the seeded fixture courses expected (see `09 §6.2` fixture `manchester_msc_cs`), sorted by tuition ascending.
2. A course with IELTS 7.0 overall is excluded when student overall = 6.5.
3. A course requiring writing 6.5 is excluded when student writing = 6.0 even if overall meets.
4. A course with no course-level IELTS row but a university general IELTS row is **excluded** by default under an IELTS filter and included with `student_status:"unknown"` when `english_unknown=include`.
5. Tuition filter excludes NULL-tuition courses and `facets.tuition.unknown` reports them.
6. Selecting two cities returns the union; selecting a city and a degree level returns the intersection.
7. Facet counts for `city` ignore the `city` filter itself but respect all others.
8. Unpublished/archived/soft-deleted courses or universities, or inactive countries, never appear (tested by seeding one of each).
9. `unverified` fees are not used for tuition filtering or display.
10. Changing filters updates the URL; reloading the URL reproduces the same results.
11. Unknown filter key → 422; `per_page=500` → 422; `page=51` → 422.
12. p95 ≤ 150 ms cached / 400 ms uncached at the load profile in `09 §4`.
13. Empty state shows "No courses match all filters" and suggests the single filter whose removal yields the most results (computed from facets).
14. Results never contain admission likelihood language; the disclaimer "Entry requirements shown are minimums published by the university. Meeting them does not guarantee an offer." is visible on the page.

### 5.8 UI

- Desktop: left filter panel (collapsible groups), results list right, sticky sort bar with result count. Mobile: "Filters (n)" button opening a full-screen sheet with "Show n results".
- Filter group order: Course/subject → Degree level → Location → Tuition (dual slider + inputs, £) → Intake → English (IELTS/PTE tabs with overall + per-skill steppers, and "Use my scores") → Accommodation → Academic → Scholarships → Study mode → More (placement, duration, verified only, ranking).
- Result card: university logo + name, course award + title, city, intake chips, tuition "£17,500/yr (2027/28)", IELTS "6.5 (6.0 each)", PTE, accommodation "from £165/week", badges (Scholarship, Placement), verified tick with tooltip date, "Shortlist ♡" and "Compare ☐" buttons.
- Active filters shown as removable chips above results, with "Clear all".
- Skeleton loaders; results stay visible while fetching new ones (no layout jump).

---

## 6. Module 1.4 — University and course detail pages

### 6.1 User stories

| ID | Story |
|---|---|
| DET-1 | As a student, I see a university overview: name, type, location map, campuses, student population, international %, ranking(s) with source |
| DET-2 | I see the university's course catalogue, filterable by level, subject, intake, and searchable |
| DET-3 | On a course page I see full course details: award, duration, mode, modules, placement, career outcomes |
| DET-4 | I see tuition fees and additional costs (deposit, bench fees, lab fees), with academic year and currency |
| DET-5 | I see entry requirements: academic (incl. my country's equivalent where available), English (IELTS/PTE/others with components), other (portfolio, work experience) |
| DET-6 | I see available intakes and application deadlines |
| DET-7 | I see accommodation options with weekly/annual costs and estimated living costs for the city |
| DET-8 | I see scholarships and funding relevant to the course and my nationality |
| DET-9 | I see official university and course links |
| DET-10 | I see when each important fact was last verified, and its source |
| DET-11 | I can report incorrect information |
| DET-12 | I see an estimated first-year cost summary (tuition + accommodation + living), clearly labelled as an estimate |
| DET-13 | If logged in with scores, I see a requirements checklist: meets / gap / unknown per requirement |
| DET-14 | I can shortlist or add to compare from the page |

### 6.2 API

```
GET /api/v1/universities/{slug}
GET /api/v1/universities/{slug}/courses?filter[degree_level]=&filter[subject]=&filter[intake_month]=&q=&page=
GET /api/v1/universities/{slug}/accommodation
GET /api/v1/universities/{slug}/scholarships?filter[course]=&filter[nationality]=
GET /api/v1/courses/{public_id}          (also resolvable via /universities/{slug}/courses/{courseSlug})
GET /api/v1/courses/{public_id}/eligibility   (auth; uses my preferences + test scores)
GET /api/v1/courses/{public_id}/cost-estimate?intake_id=&accommodation_option_id=&room_type=
POST /api/v1/data-reports   {subject_type, subject_public_id, field?, message}   (auth or CAPTCHA)
```

`GET /api/v1/courses/{id}` response (abridged):
```json
{
  "data": {
    "id": "01JCB3...", "title": "Data Science", "award": "MSc", "degree_level": "postgraduate_taught",
    "study_mode": "full_time", "duration_months": 12, "has_placement": true, "placement_duration_months": 12,
    "summary": "...", "description": "...", "modules": [{"name":"Machine Learning","credits":15,"core":true}],
    "career_outcomes": "...", "course_url": "https://www.example.ac.uk/...",
    "university": {"slug":"...","name":"...","logo_url":"..."},
    "campus": {"name":"City Campus","city":"Manchester","postcode":"M1 ...","lat":53.47,"lng":-2.24},
    "subjects": [{"slug":"data-science","name":"Data Science"}],
    "intakes": [
      {"id":"01J...","month":9,"year":2027,"start_date":"2027-09-20","application_deadline":"2027-07-31","deposit_deadline":"2027-08-01","cas_deadline":null,
       "provenance":{"source_url":"...","academic_year":"2027/28","verified_at":"2026-10-12T09:00:00Z","status":"verified"}}
    ],
    "fees": [
      {"type":"tuition_international","period":"per_year","amount_minor":1750000,"currency":"GBP","intake_id":null,"notes":null,
       "provenance":{"source_url":"...","academic_year":"2027/28","effective_from":"2027-08-01","effective_to":"2028-07-31","verified_at":"...","status":"verified"}},
      {"type":"deposit","period":"one_off","amount_minor":300000,"currency":"GBP","provenance":{...}}
    ],
    "requirements": {
      "english": [
        {"test":"ielts_academic","overall":6.5,"components":{"speaking":6.0,"writing":6.0,"reading":6.0,"listening":6.0},"provenance":{...}},
        {"test":"pte_academic","overall":58,"components":{"speaking":51,"writing":51,"reading":51,"listening":51},"provenance":{...}}
      ],
      "academic": [
        {"description":"UK 2:1 honours degree or equivalent in a quantitative subject","source_country":null,"provenance":{...}},
        {"description":"Nepal: Bachelor's degree with 65% or CGPA 3.0","source_country":"NP","min_grade_normalised":65,"provenance":{...}}
      ],
      "other": [{"kind":"work_experience","description":"Not required","is_mandatory":false,"provenance":{...}}],
      "general_guidance": []
    },
    "scholarships": [{"id":"...","name":"International Excellence Scholarship","amount_text":"£3,000 off tuition","is_automatic":true,"deadline":null,"url":"...","provenance":{...}}],
    "accommodation_summary": {"available":true,"from_weekly_minor":16500,"to_weekly_minor":28900,"currency":"GBP","options_count":5},
    "living_cost_guidance": {"city":"Manchester","amount_minor":110000,"period":"per_month","currency":"GBP","source_url":"...","verified_at":"..."},
    "facts_verified": true, "oldest_verified_at": "2026-09-01T00:00:00Z",
    "disclaimer_key": "course_detail_v1"
  }
}
```

`GET /courses/{id}/eligibility` (auth):
```json
{ "data": {
  "overall": "gap",
  "items": [
    {"kind":"english","test":"ielts_academic","status":"gap","required":{"overall":6.5,"writing":6.0},"yours":{"overall":6.5,"writing":5.5},"gaps":["writing: need 6.0, you have 5.5"],"basis":"verified"},
    {"kind":"academic","status":"meets","required":"65%","yours":"72%","basis":"verified"},
    {"kind":"tuition_budget","status":"meets","required_minor":1750000,"yours_minor":1800000,"basis":"verified"}
  ],
  "disclaimer": "This compares your details with published minimum requirements. It is not an admission decision."
}}
```
Statuses: `meets`, `gap`, `unknown` (no data on either side), `not_provided` (student hasn't given that info). `overall` = worst of mandatory items (`gap` > `unknown` > `meets`).

`cost-estimate` returns line items `tuition`, `deposit` (informational), `accommodation` (weekly × contract weeks), `living` (city monthly guidance × `min(duration_months, 12)`, excluding rent because accommodation is a separate line), each with `basis` (`verified` | `estimate`) and a total labelled "Estimated first-year cost".

### 6.3 Acceptance criteria (detail)

1. Every money value renders with currency symbol, period and academic year.
2. Every fact block renders "Last verified" date and a source link; `stale` facts render the amber warning; `unverified` facts are absent.
3. English requirements are shown per test with components; a university-wide general requirement appears only under "General guidance" and never in the eligibility check when a course-level row exists.
4. Eligibility: student IELTS 6.5 overall, writing 5.5 vs course 6.5 / 6.0 each → `english.status = gap`, gap message names writing.
5. Cost estimate labels any line based on `living_cost_guidance` or derived values as `estimate`, and the total as "Estimated".
6. A data report creates a `data_reports` row, notifies data managers (queue), and shows a confirmation; 5 reports/hour/user limit.
7. University and course pages are ISR-rendered with JSON-LD (`CollegeOrUniversity`, `Course`) and canonical URLs; publish in admin triggers on-demand revalidation within 60 s.
8. 404 for unpublished, archived, or inactive-country content; 301 redirect when a slug changes (store `slug_history`).
9. No text on the page claims or implies guaranteed admission or visa.

### 6.4 Page layout (course detail)

1. Header: university logo, course award + title, city, badges, primary CTAs (Shortlist, Compare, Official course page ↗).
2. Key facts strip: duration, mode, next intake + deadline, tuition/yr, IELTS overall, PTE overall.
3. Tabs or anchored sections: Overview · Entry requirements · Fees & costs · Intakes & deadlines · Accommodation · Scholarships · Modules · Careers · Sources.
4. "Your eligibility" side card (auth) or "Add your scores to check eligibility" CTA.
5. "Sources & verification" section listing every source URL with verification dates.
6. Footer disclaimer.

---

## 7. Module 1.5 — Shortlist

### 7.1 User stories

| ID | Story |
|---|---|
| SL-1 | I can add/remove a course (optionally a specific intake) to my shortlist from search results, detail pages and compare |
| SL-2 | I can view my shortlist with key facts and eligibility status |
| SL-3 | I can add a private note and set a status (considering, applying, applied, offer, rejected, withdrawn) |
| SL-4 | I can reorder by priority |
| SL-5 | I'm told when a shortlisted course's fees, requirements or deadlines changed since I saved it |
| SL-6 | I'm reminded before a shortlisted intake's application deadline (14 and 3 days before) by email and in-app |
| SL-7 | I can create up to 5 named shortlists (e.g. "Safe", "Dream") |
| SL-8 | As a guest, I can shortlist up to 20 items locally and keep them after signing up |
| SL-9 | I can export my shortlist as PDF/CSV |

### 7.2 API

```
GET    /api/v1/shortlists
POST   /api/v1/shortlists                     {name}                       (≤5)
PATCH  /api/v1/shortlists/{id}                {name}
DELETE /api/v1/shortlists/{id}                (not default)
GET    /api/v1/shortlists/{id}/items?sort=priority|deadline|tuition
POST   /api/v1/shortlists/{id}/items          {course_id, intake_id?, note?}   → 201; duplicate → 200 existing
PATCH  /api/v1/shortlists/{id}/items/{itemId} {note?, status?, priority?}
DELETE /api/v1/shortlists/{id}/items/{itemId}
POST   /api/v1/shortlists/{id}/items/reorder  {item_ids:[...]}
POST   /api/v1/shortlists/merge               {items:[{course_id,intake_id?}], guest_token}
GET    /api/v1/shortlists/{id}/export?format=csv|pdf
GET    /api/v1/shortlist-ids                  (light endpoint: course ids in any shortlist, for heart icons; cached 60 s)
```

### 7.3 Acceptance criteria

1. Adding saves a `snapshot` (tuition, English reqs, deadline, verified_at). Max 200 items per shortlist → 422 beyond.
2. When any snapshotted value differs from current published data, the item shows "Changed since you saved" with a diff (old → new). Dismissing updates the snapshot.
3. Deadline reminders: scheduled daily job at 08:00 in the user's timezone; idempotent (one reminder per item per threshold); respects notification preferences.
4. If a shortlisted course is unpublished or deleted, the item stays, greyed out, labelled "No longer available".
5. Student B cannot read/modify Student A's shortlist (404).
6. Export CSV columns: university, course, award, city, intake, deadline, tuition, currency, academic year, IELTS, PTE, status, note, last verified.

---

## 8. Module 1.5b — Compare

- Up to **4** courses. Guests: stored in `localStorage`; users: `compare_sets`.
- `GET /api/v1/compare?courses=id1,id2,id3` → aligned rows: university, city, award, duration, mode, intakes, deadlines, tuition/yr, deposit, IELTS overall/components, PTE, academic req (for my nationality if present), accommodation from/to, scholarships count, placement, ranking, verified dates, my eligibility (auth).
- UI: sticky header with course names; highlight best value per row (lowest tuition, earliest intake, lowest English req) with neutral styling, not "recommended".
- Acceptance: 5th add → toast "Compare holds up to 4 courses"; mixed currencies impossible in Phase 1 (GBP only) but API returns per-cell currency regardless.

---

## 9. Module 1.6 — Student dashboard (Phase 1 widgets)

- Welcome + profile completeness (name, country, preferences, test scores).
- "Your shortlist" summary: count, next deadline, changed items.
- "Saved searches" with new-result counts.
- "Upcoming deadlines" (next 60 days from shortlist).
- "Recently viewed" (last 10 courses, stored in Redis list per user, TTL 30 days).
- Placeholder cards (behind flags, hidden in Phase 1): AI matches, IELTS/PTE practice, interview prep, counsellors.

API: `GET /api/v1/dashboard` → aggregated payload (single call, cached per user 60 s, busted on shortlist change).

---

## 10. Saved searches

```
GET/POST /api/v1/saved-searches     {name, query, notify_new_results}
PATCH/DELETE /api/v1/saved-searches/{id}
```
- ≤ 20 per user. Weekly job (Monday 08:00 user tz) runs each `notify_new_results` search with `published_at > last_notified_at`, emails if ≥1 new result.

---

## 11. Content, legal and SEO

- Disclaimers (stored as versioned content keys, rendered everywhere relevant):
  - `search_results_v1`, `course_detail_v1`, `eligibility_v1`, `cost_estimate_v1`.
- "How we verify data" page explaining sources, verification dates and staleness.
- Sitemaps: `/sitemap-universities.xml`, `/sitemap-courses-{n}.xml` (≤ 50k URLs each), regenerated nightly.
- `robots.txt` disallows search result pages with more than 2 filters (avoid crawl explosion); canonical on `/courses` to filter-light versions.
- Open Graph images per university (generated at build).

---

## 12. Phase 1 non-functional acceptance

| Check | Target |
|---|---|
| Concurrent virtual users (mixed browse/search/detail/shortlist) | 20,000 VUs sustained 30 min; spike to 50,000 for 5 min (see `09 §4`) |
| Search p95 | ≤ 150 ms cached, ≤ 400 ms uncached |
| Detail API p95 | ≤ 120 ms |
| Error rate | < 0.1% (excluding intentional 4xx) |
| Cache hit ratio (search) | ≥ 70% under realistic query distribution |
| Lighthouse (mobile) on `/courses` and course detail | Performance ≥ 85, Accessibility ≥ 95, SEO ≥ 95 |
| Security | `09 §5` checklist, zero High findings |

## 13. Phase 1 out of scope

AI matching, AI explanations, consultancy listings, counsellor booking, payments, IELTS/PTE/interview modules, currency conversion, non-UK destinations, mobile apps, consultancy portal.
