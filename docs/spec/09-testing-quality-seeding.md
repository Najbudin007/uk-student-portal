# 09 — Testing, Load, Security and Seeder Data

Applies to every module. A module is not done until its row in §7 is green.

---

## 1. Test pyramid and tools

| Layer | Tool | Where | Runs |
|---|---|---|---|
| Unit (PHP) | Pest | `services/core-api/tests/Unit` | every push |
| Feature/integration (PHP, real Postgres + Redis) | Pest + `RefreshDatabase` + Testcontainers or CI services | `tests/Feature` | every push |
| Authorization matrix | Pest datasets | `tests/Feature/Authorization` | every push |
| Unit/integration (Python) | pytest, pytest-asyncio, respx (HTTP mocks) | `services/ai/tests` | every push |
| AI quality (golden/calibration sets) | pytest + LLM-judge + stored expected outputs | `services/ai/evals` | on prompt/model change + nightly |
| Frontend unit | Vitest + Testing Library | `apps/*/src/**/*.test.tsx` | every push |
| Contract | OpenAPI schema validation (Spectral lint) + response validation in feature tests | CI | every push |
| E2E | Playwright (Chromium, WebKit, mobile viewport) | `tests/e2e` | every PR (smoke subset), nightly (full) |
| Accessibility | @axe-core/playwright | `tests/e2e` | every PR |
| Smoke | Playwright + k6 small script | `tests/smoke` | after every deploy (staging, prod) |
| Load | k6 (+ k6 operator for distributed) | `tests/load` | per module before release, weekly on `loadtest` env |
| Security | Semgrep, Trivy, composer/pnpm/pip audit, gitleaks, OWASP ZAP, manual pentest | CI + pre-release | see §5 |
| Mutation (critical rules) | Infection (PHP) | consultancy gating, eligibility, refunds | nightly |

Coverage gates: backend new code ≥ 80% lines; critical domains (eligibility, consultancy gating, bookings/payments, RBAC) ≥ 95% and mutation score ≥ 80%.

## 2. Phase 1 test inventory (minimum)

### Accounts
- OTP request: valid number (several countries: NP, IN, BD, NG, GB), invalid/landline number, identical response for registered vs unregistered, send limits per phone/IP/day, CAPTCHA trigger, provider failover (primary error → secondary), code never logged (assert on log output).
- OTP verify: correct, wrong (attempts_remaining), lock after 5, expired, reused, superseded challenge, constant-time compare (unit), signup_token expiry.
- Signup complete: creates user/role/shortlist/consents; missing terms → 422; duplicate phone race (two concurrent verifies) → one user.
- Google OAuth: new user, existing link, verified-email link, unverified email rejected, bad state/PKCE, wrong `aud`, mobile ID-token endpoint. Google mocked with a local JWKS in tests.
- Linking/changing phone, unlinking Google (last-method guard), sessions revoked after phone change.
- Suspended user cannot sign in by either method.
- Refresh rotation + reuse detection revokes family.
- Staff login: password + MFA, lockout.
- Export and delete jobs; erasure after 30 days removes PII (assert columns nulled/anonymised).

### Directory and search
- Publish rules (missing fields block publish).
- Search index builder: per-row derivation (tuition basis, IELTS min component, facts_verified) — table-driven tests with fixtures.
- Every acceptance criterion in `04 §5.7` as a feature test.
- Disjunctive facets correctness (property-based test with random filter combos vs naive SQL oracle on small dataset).
- Cache: key normalisation (param order irrelevant), version bump invalidates, per-user fields not cached across users.
- Inactive country / unpublished / deleted / unverified exclusion dataset test.

### Detail pages
- Provenance rendered for every fact type (component tests + e2e).
- Eligibility engine: table-driven cases (meets, gap per component, unknown, not_provided, general-guidance-only).
- Cost estimate labelling.
- Slug change redirect.

### Shortlist and compare
- CRUD, limits, duplicate add idempotent, cross-user 404, snapshot diffs, deadline reminder job idempotency and timezone (Asia/Kathmandu +05:45, Europe/London DST).

### Admin
- Imports: validate, apply, rollback, idempotent re-upload, 20k-row performance.
- Verification queue actions, staleness job, change request four-eyes.
- Audit log entries for every admin write.

### E2E journeys (Playwright)
1. Guest searches canonical query (§`04 5.2`), opens course, shortlists (guest), signs up with a test phone number + OTP `000000`, sees shortlist merged.
1b. New user signs in with Google (mock OAuth server in e2e), completes profile, lands on dashboard.
2. Student sets IELTS scores, filters "within my ability", opens course with gap, sees eligibility gap.
3. Compare 4 courses, attempt 5th.
4. Admin imports fees CSV, verifies, publishes; student sees new fee within 60 s and "changed since you saved" on shortlist.
5. Student reports wrong info; admin resolves.

## 3. Smoke tests (post-deploy, < 3 min)

Per environment, read-only (plus a dedicated smoke user):
- `/health/ready` on all services.
- Home page 200, `/courses?filter[city]=manchester` returns ≥ 1 result.
- University and course detail render with "Last verified".
- Sign in with the smoke user (staging: test number + fixed code; production: pre-provisioned refresh token in the secret store, never a real OTP), add/remove shortlist item.
- Admin login (smoke admin with TOTP seed in secret store), open verification queue.
- Phase 2+: matches endpoint returns 200; consultancy recs contain only approved ids.
- Phase 3+: start and end a text-mode interview; submit a reading drill.
- Phase 4+: slots endpoint; Stripe test-mode booking in staging only.
Failure in production smoke → automatic rollback of the deployment.

## 4. Load testing

### 4.1 Environment
`loadtest` env mirrors production sizing (same instance classes, replica count, PgBouncer, Redis cluster), seeded with the `loadtest` profile (§6.3). Load generators distributed (k6 operator, ≥ 10 pods) in the same region; CDN bypassed for origin tests, and a separate run through the CDN.

### 4.2 Workload model (Phase 1)

| Scenario | Share of VUs | Think time | Behaviour |
|---|---|---|---|
| Browse & search (anon) | 55% | 3–8 s | landing → search with 1–5 random filters (realistic distribution from fixture of top 500 queries) → paginate → open 2 course details |
| Logged-in search + shortlist | 25% | 3–8 s | sign in (pre-issued tokens; plus a separate OTP load test at 200 req/s against a stub SMS driver) → search with "use my profile" → detail → add/remove shortlist → view shortlist |
| University browsing | 15% | 5–10 s | universities list → university detail → courses tab |
| Autocomplete typing | 5% | 200 ms between keystrokes | suggest endpoint bursts |

### 4.3 Profiles and pass criteria

| Test | Load | Duration | Pass criteria |
|---|---|---|---|
| Baseline | 2,000 VUs | 15 min | All SLOs in `01 §9` |
| **Sustained target** | **20,000 VUs** | 30 min | p95 search ≤ 400 ms (uncached path) and ≤ 150 ms overall cached mix; detail p95 ≤ 120 ms; error rate < 0.1%; DB CPU < 70%; no queue growth |
| **Spike** | 0 → 50,000 VUs in 2 min, hold 5 min | 10 min | error rate < 1% during ramp, < 0.1% after autoscale settles (≤ 3 min); no 5xx storm; recovery without manual action |
| Soak | 10,000 VUs | 4 h | no memory growth > 10%, no connection leaks, p95 stable |
| Breakpoint | ramp until SLO breach | – | record max sustainable rps; must be ≥ 2× sustained target rps |

Later phases add: AI matching (1,000 concurrent refreshes), interview voice sessions (2,000 concurrent, first-audio p95 ≤ 1.5 s, using recorded audio fixtures and a mocked LLM for capacity tests plus a smaller real-provider run), exam autosave (10,000 concurrent attempts, autosave every 15 s), booking race (500 VUs on one slot → exactly one booking).

### 4.4 Reporting
k6 results → Prometheus/Grafana; HTML summary attached to the release PR; regression > 15% on any p95 vs last release blocks release.

## 5. Security testing

### Per module checklist
- [ ] Authorization matrix test exists for every new route (`03 §7`).
- [ ] IDOR tests with another user's `public_id`.
- [ ] Input validation fuzzing on new endpoints (Schemathesis against OpenAPI, run in CI against ephemeral env).
- [ ] Rate limits verified by test.
- [ ] Semgrep (PHP, TS, Python rulesets + custom: raw SQL concatenation, missing `authorize()`, LLM output used in queries) — zero High.
- [ ] Dependency + container scans — zero High/Critical unwaived.
- [ ] gitleaks — zero findings.
- [ ] OWASP ZAP baseline + authenticated active scan on staging — zero High; Mediums triaged.
- [ ] Security headers test (CSP, HSTS, frame-ancestors) in e2e.
- [ ] File upload tests: wrong MIME, polyglot, oversize, EICAR test file rejected.
- [ ] AI-specific (Phase 2+): prompt-injection fixtures in course descriptions, consultancy bios and student free text; hallucinated entity drop; PII not present in provider request logs (assert on mocked provider payloads).
- [ ] Payments (Phase 4): webhook signature failure, replay, amount tampering, idempotency.

### Pre-launch (each phase going to production)
External penetration test (scope: web, admin, API, AI endpoints); remediation of all High before launch; retest.

## 6. Seeder data plans

Seeders are idempotent (`updateOrCreate` by natural keys), profile-based, and deterministic (fixed Faker seed).

```
php artisan db:seed --class=ProfileSeeder --profile=local|staging|loadtest|demo
```

### 6.1 Reference seed (all profiles, also production)
- `currencies`: GBP, AUD, CAD, NZD, USD, EUR, NPR, INR, BDT, PKR, NGN, LKR.
- `countries`: all ISO countries (`is_source=true`); GB (`is_destination`, `active`), AU/CA/NZ (`is_destination`, `inactive`).
- `destination_settings` for GB (intakes {1,5,9}, staleness 180, supported tests IELTS Academic, IELTS UKVI, PTE Academic, TOEFL iBT, Duolingo).
- UK `regions`: 4 nations + 9 English regions + Scottish/Welsh/NI subdivisions as needed; `cities`: ~120 UK university towns/cities with coordinates.
- `subjects`: ~25 top-level and ~250 subjects (Computing > Computer Science, Data Science, Cyber Security, AI; Business > MBA, Finance, Marketing; Engineering > Civil, Mechanical, Electrical; Health > Nursing, Public Health; etc.).
- `qualifications`: Nepal (+2/NEB, Bachelor 3-yr/4-yr with %/CGPA), India (Class XII, Bachelor %/CGPA 10), Bangladesh (HSC, Bachelor CGPA 4), Pakistan (HSSC, Bachelor), Nigeria (WAEC/NECO, Bachelor class), Sri Lanka (A/L), UK (A-Level, UK degree classes), IB.
- RBAC roles and permissions (`03`), feature flags (all `false` in prod, Phase 1 flags `true` elsewhere).
- Disclaimers content keys.

### 6.2 `local` and `staging` profiles (functional, realistic)
- **60 UK universities** (fictionalised names such as "University of Northbridge", but realistic distribution across nations/regions/types; logos as generated placeholders). Clearly marked as sample data (`external_refs.sample=true`).
- **~3,000 courses**: mix of degree levels (40% PGT, 35% UG, 10% foundation/pre-masters, 10% PGR, 5% other), modes, durations, placement options.
- **Intakes**: Sept for all, Jan for ~40%, May for ~10%; years current+1 and +2; deadlines realistic.
- **Fees**: international tuition £11,500–£38,000/yr (PGT median ~£18,500; MBA up to £45,000), deposits £2,000–£5,000; academic years 2026/27 and 2027/28; 80% `verified`, 10% `stale`, 5% `unverified`, 5% `disputed`; ~3% with only a `total` fee.
- **English requirements**: IELTS 5.5–7.5 with component patterns (e.g. 6.5/6.0 each; 7.0/6.5 writing); PTE mapped (e.g. IELTS 6.5 ≈ PTE 58–64 as configured by fixture, not a hardcoded rule); ~4% of courses with only a university-level general requirement.
- **Academic requirements**: generic + country-specific rows for NP, IN, BD, NG on ~50% of courses.
- **Accommodation**: 2–8 options per university, £110–£320/week, contracts 40–51 weeks; 10% of universities with none.
- **Scholarships**: 1–5 per university, ~60% of courses linked.
- **Rankings**: sample publishers for ~70% of universities, marked as sample.
- **Named fixtures** used by tests (must exist exactly):
  - `manchester_msc_cs`: 9 MSc Computer Science courses in Manchester across 6 universities, defined exactly in the table below so the canonical search test (`04 §5.2`) is deterministic.
  - `data_science_england_budget`: 12 MSc Data Science courses across England for Phase 2 matching tests.
  - `general_guidance_only`: course without course-level English requirement.
  - `stale_fee`, `unverified_fee`, `disputed_requirement`, `archived_university`, `inactive_country_university` (AU).
- **Users**: 1 super admin, 2 data managers, 1 consultancy manager, 1 support, 1 content manager, 1 finance admin (all with known TOTP seeds in local only); 200 students with varied profiles, scores and shortlists; smoke users per env.
- Phase 2+: 25 consultancies (15 approved, 3 pending, 3 suspended, 2 deactivated, 2 rejected), 80 counsellors, sponsored placements (2 active, 1 expired), a fake-name hallucination fixture.
- Phase 3+: IELTS question bank (≥ 4 full mocks, 200 drills), interview templates (≥ 150 per UK type), knowledge docs (official guidance summaries with source URLs), calibration sets (from consented, anonymised data only).
- Phase 4+: PTE bank (≥ 3 full mocks), counsellor availability across timezones, bookings in every status.

`manchester_msc_cs` fixture (canonical query: student IELTS 6.5 overall, 6.0 in each component; tuition ≤ £18,000; September; accommodation required):

| Course | Tuition/yr | Intake | Accommodation | IELTS overall / min component | In canonical result? |
|---|---|---|---|---|---|
| Uni A MSc CS | £15,500 | Sep | yes | 6.0 / 5.5 | ✓ |
| Uni A MSc Advanced CS | £21,000 | Sep | yes | 6.5 / 6.0 | ✗ tuition |
| Uni B MSc CS | £17,000 | Sep | yes | 6.5 / 6.0 | ✓ |
| Uni B MSc CS (Jan) | £17,000 | Jan | yes | 6.5 / 6.0 | ✗ intake |
| Uni C MSc CS | £17,950 | Sep | yes | 6.5 / 6.0 | ✓ |
| Uni C MSc CS with AI | £18,500 | Sep | yes | 6.5 / 6.0 | ✗ tuition |
| Uni D MSc CS | £16,000 | Sep | no | 6.5 / 6.0 | ✗ accommodation |
| Uni E MSc CS | £16,500 | Sep | yes | 7.0 / 6.5 | ✗ IELTS |
| Uni F MSc CS | £16,800 | Sep | yes | 6.5 / writing 6.5 | ✗ component |
Expected sorted result (tuition asc): Uni A (£15,500), Uni B (£17,000), Uni C (£17,950).

### 6.3 `loadtest` profile (volume)
- 170 universities (≈ real UK sector size), 25,000 courses, 60,000 intakes, 150,000 fee rows, 120,000 requirement rows, 2,000 accommodation options.
- 500,000 students with profiles and preferences; 2M shortlist items; 5M search_logs rows (for partition/size realism).
- Phase 2+: 300 consultancies, 3,000 counsellors; 1M recommendation_logs.
- Phase 3+: 2M exam attempts, 500k interview sessions with turns.
- Generated with COPY-based bulk seeders (`php artisan seed:bulk`) in < 30 min; search index fully built before tests.

### 6.4 `demo` profile
Small, polished dataset for client demos: 15 universities with complete, attractive content, 5 demo students with rich histories, everything verified, no sample warnings in UI except the footer "Demo data" badge.

### 6.5 Production
Only reference seed. Real university data enters via the admin import pipeline and verification workflow, never via seeders.

## 7. Release gate checklist (per module)

| Gate | Evidence |
|---|---|
| Acceptance tests green | CI run link |
| Coverage / mutation thresholds | CI report |
| Authorization matrix complete | RouteMatrixTest |
| Smoke on staging | smoke job |
| Load profile passed | k6 report attached to PR |
| Security checklist | Semgrep/Trivy/ZAP reports, pentest (phase launch) |
| Seeders for local/staging/loadtest/demo | seeder run logs |
| Accessibility | axe report |
| Observability | dashboard + alert links |
| Docs/OpenAPI updated | diff |
