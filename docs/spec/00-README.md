# InterviewReady AI — Implementation Specification (Claude Code edition)

> **Read this file first.** It explains how the spec is organised, the non-negotiable rules, and the exact build order. Every other file in `spec/` assumes you have read this one.

Version: 1.0 · Date: 2026-11-03 · Status: Approved for Phase 1 build

---

## 1. How to use this spec with Claude Code

1. Copy the whole `spec/` folder into the monorepo at `docs/spec/`.
2. Add a root `CLAUDE.md` that contains section 4 ("Non-negotiable rules") and section 6 ("Conventions") of this file verbatim, plus: `Before implementing any module, read docs/spec/00-README.md and the module's own spec file.`
3. Work **one module at a time**, in the order listed in section 5. A module is not done until every item in its Definition of Done (section 7) passes.
4. When a spec file says **MUST**, it is a hard requirement with an acceptance test. **SHOULD** is strongly preferred; deviations need a note in the PR. **MAY** is optional.
5. If the spec is silent or contradictory, stop and ask. Do not invent business rules.

## 2. File map

| File | Contents |
|---|---|
| `00-README.md` | This file. Rules, build order, conventions, Definition of Done |
| `01-architecture.md` | Services, repo layout, scalability design, caching, queues, API conventions, infrastructure, NFRs |
| `02-data-model.md` | Complete PostgreSQL schema for all modules, relationships, indexes, enums |
| `03-rbac-security.md` | Roles, permissions matrix, tenancy, auth flows, security controls |
| `04-phase1-student-portal.md` | **Deepest file.** Accounts, UK university directory, search and filters, shortlist, detail pages, compare. User stories, API, UI, acceptance criteria |
| `05-admin-dashboard.md` | Admin app: university/course/fee/requirement data management, import pipeline, verification workflow, and the admin sections for later phases |
| `06-phase2-matching-consultancy.md` | Student profiling, AI university matching, admin-controlled consultancy recommendations |
| `07-phase3-interview-ielts.md` | AI university/Pre-CAS/UKVI interview engine, IELTS engine |
| `08-phase4-5-pte-counselling-expansion.md` | PTE engine, counsellor booking and payments, consultancy portal, analytics, country expansion |
| `09-testing-quality-seeding.md` | Test strategy, smoke, load (tens of thousands of concurrent users), security testing, seeder data plans per module |
| `10-ui-ux.md` | UI/UX plan: principles, design system, navigation, screen-by-screen specs for every portal, accessibility, mobile-first rules |
| `11-platform-tenancy-billing.md` | **Draft.** AI mock interview as the Phase 1 core: consultancy tenancy, partner portal, acquisition channels, free demo + paid university interviews, credit ledger, eSewa/Khalti payments, referrals, promos, mobile-ready API. Open decisions D-1…D-12 |
| `12-mvp-interview-platform.md` | **Approved. Current plan.** MVP: Pre-CAS and UKVI interview practice (registration, question bank with real-question provenance, video recording, AI feedback, dashboard, paid credits, admin). Supersedes the build order in §5. Decisions M-1…M-13 |
| `13-mvp-architecture-schema.md` | **For review.** MVP architecture, services, data ownership and the full database schema built in Phase 0 |
| `14-evaluation-pipeline.md` | **Built 2026-12-02, for review.** Real interviews end to end: sessions, recordings, transcription, the evidence-based evaluation pipeline, staff review, calibration, eSewa. Decisions D-14.1…D-14.4 and deviations from `12` |
| `15-tenancy-and-university-patterns.md` | **Built 2026-12-02/03, for review.** Super-admin tenancy (consultancies, students per tenant, revenue), versioned per-university interview patterns with source verification and four-eyes approval, and the consultancy portal (`apps/partner`, no billing yet) with row-level security. Decisions D-15.1…D-15.8 |
| `16-production-readiness.md` | **For review.** What is missing before real students and real payments: launch blockers, payment readiness, quality gates, operations, and a suggested order |

## 3. Product summary (one paragraph)

InterviewReady AI is a UK study-abroad platform. Students discover and compare UK universities and courses, check entry requirements against their profile, prepare for IELTS and PTE, rehearse university and UKVI credibility interviews with an AI interviewer, receive AI guidance, and connect with **admin-approved** consultancies and counsellors. Phase 1 destination is the **United Kingdom only**; the schema supports other countries (AU, CA, NZ) from day one, but they remain inactive.

## 4. Non-negotiable rules

These apply to every module, every PR. Each has at least one automated test.

1. **Laravel is the source of truth** for auth, users, universities, courses, fees, requirements, consultancies, bookings, payments and permissions. The Python AI service never writes to those tables directly; it reads via read-only DB role or via Laravel internal API, and writes only to AI-owned tables (sessions, evaluations, embeddings, AI logs).
2. **Approved-consultancy restriction is enforced in the database query**, never in the prompt. Every query that returns consultancies for recommendation MUST include `status = 'approved' AND is_active = true AND deleted_at IS NULL` plus eligibility filters. The API response MUST be built from DB rows; any AI-generated name that doesn't map to a valid `consultancy_id` is discarded and logged.
3. **Sponsored ≠ relevant.** Sponsored/featured placement is stored and rendered separately from relevance rank and is always labelled "Sponsored" in the UI and `is_sponsored: true` in the API.
4. **Facts carry provenance.** Every fee, entry requirement, English requirement, intake/deadline and accommodation cost row stores `source_url`, `verified_at`, `academic_year`, `effective_from`, `effective_to`, `currency` (where money). The UI shows "Last verified {date}".
5. **Requirements are course-level.** English and academic requirements attach to a course (optionally a course intake). A university-level default may exist but is labelled as "general guidance" and is never used for eligibility if a course-level row exists.
6. **AI never guarantees outcomes.** No output may say a student "will" be admitted or "will" get a visa. A post-generation guardrail checks for this (see `06` and `07`). AI output distinguishes "Verified requirement" from "AI estimate".
7. **No destination rules in shared engines.** IELTS and PTE engines are destination-agnostic. Anything UK-specific (UKVI, CAS, UK interview types) lives in destination-scoped config (`destination_settings`, `interview_types.country_id`).
8. **Country-aware from day one.** Every destination-specific table has `country_id`. UK (`GB`) is the only `countries.status = 'active'` row in Phase 1. Public endpoints only return data for active countries.
9. **Every recommendation is auditable.** Store inputs snapshot, rule ids, scores, and reason text in `recommendation_logs`.
10. **Student owns their data.** Consultancy membership never grants ownership of a student profile or learning history. Consultancies see only what a student explicitly shares (consent record).
11. **Money is integer minor units** (`amount_minor BIGINT`, `currency CHAR(3)`). Never floats.
12. **All timestamps are `timestamptz` in UTC.** Convert to user timezone at the edge.
13. **No scripted answers.** AI output never gives a full model answer for the student to repeat. Feedback says what a strong answer would cover and quotes the student's own words to build on (`12 §8.3`).
14. **No judgement of appearance or accent.** Video frames are never sent to any AI model; only transcripts and timing metrics. Communication is scored on comprehensibility, never accent, appearance, ethnicity, skin tone, gender, religion or nationality.
15. **Independence disclosure.** The platform is independent and not affiliated with any UK university, UKVI or the Home Office; this is stated on the footer, sign-up, interview start, every report and the payment page.
16. **Recordings are private.** Private bucket, no public URLs; playback only via a signed URL valid ≤ 5 minutes after an ownership check; deletion removes the object within 1 minute.
17. **Collect only what the practice needs.** Every profile field has a stated purpose (`12 §5.3`). No document uploads, passport numbers or bank details; the ID-check frame is never stored or uploaded.
18. **Never claim a question was asked unless a verified source says so.** Question provenance (`12 §3.2`) comes only from verified sources of an "asked" type; the AI never invents "previously asked" questions.

## 5. Build order

Build the **schema and permissions for all modules early** (migrations for later modules can land as empty tables when their phase starts, but enums, `countries`, RBAC roles and permissions are seeded in Phase 1). Interfaces ship phase by phase.

| Step | Module | Spec |
|---|---|---|
| 0 | Monorepo scaffolding, CI, Docker dev env, observability baseline | `01` |
| 1.1 | Countries, destination settings, RBAC seed, auth (student phone OTP + Google OAuth2 sign-in, staff email+password+MFA) | `02`, `03`, `04 §3` |
| 1.2 | University directory data model + admin CRUD + CSV import + verification workflow | `04 §4`, `05 §2–5` |
| 1.3 | Search and filters (Postgres FTS + facets, Redis cache) | `04 §5` |
| 1.4 | University and course detail pages | `04 §6` |
| 1.5 | Shortlist and compare | `04 §7–8` |
| 1.6 | Student dashboard shell (Phase 1 widgets) | `04 §9` |
| 2.x | Student profile, AI matching, consultancy catalogue + recommendations | `06` |
| 3.x | Interview engine, IELTS engine | `07` |
| 4.x | PTE engine, counsellor booking + payments | `08` |
| 5.x | Consultancy portal, advanced plans, analytics, AU/CA/NZ | `08` |
| Later | Mobile apps (React Native/Expo, reusing the same API) | `01 §10` |

## 6. Conventions

- **Monorepo** (pnpm workspaces + Turborepo for JS; Composer for Laravel; uv/Poetry for Python):
  ```
  apps/web            Next.js 15 (App Router) — student portal (public + authenticated)
  apps/admin          Next.js — admin dashboard (separate deploy, separate domain)
  apps/partner        Next.js — consultancy/counsellor portal (Phase 4–5)
  services/core-api   Laravel 12 (PHP 8.3)
  services/ai         FastAPI (Python 3.12)
  packages/ui         Shared React components (shadcn/ui + Tailwind)
  packages/api-client Generated TS client from OpenAPI
  packages/config     ESLint, TS, Tailwind presets
  infra/              Docker, Terraform, k8s manifests
  tests/load          k6 scripts
  tests/e2e           Playwright
  docs/spec           This spec
  ```
- **API**: REST, JSON, versioned under `/api/v1`. OpenAPI 3.1 spec generated from Laravel (Scribe or l5-swagger) and committed; `packages/api-client` regenerated in CI.
- **IDs**: `BIGINT` identity internally; public-facing IDs are ULIDs in a `public_id CHAR(26)` column or slugs. Never expose sequential IDs in URLs.
- **Naming**: tables plural snake_case; columns snake_case; JSON responses snake_case; TS types PascalCase generated from OpenAPI.
- **Soft deletes** on all business entities (`deleted_at`). Hard delete only for GDPR erasure jobs.
- **Every table** has `created_at`, `updated_at`; business tables also `created_by`, `updated_by` (FK users, nullable).
- **Branching**: trunk-based; short-lived feature branches; PR requires green CI + one review.
- **Commits**: Conventional Commits (`feat(directory): …`).
- **Feature flags**: `feature_flags` table + Redis cache; every phase's UI sits behind a flag.

## 7. Definition of Done (per module)

A module is done only when **all** are true:

- [ ] All user stories in the module spec implemented; every acceptance criterion has a passing automated test (Pest for Laravel, pytest for AI, Vitest for components, Playwright for flows).
- [ ] Line coverage ≥ 80% for new backend code; 100% of permission checks and of the non-negotiable rules touched by the module are tested.
- [ ] Smoke test suite for the module passes against staging after deploy.
- [ ] Load test for the module meets the targets in `09 §4` (p95 latency and error rate at target concurrency).
- [ ] Security checklist in `09 §5` passes (authZ tests, OWASP ZAP baseline with no High findings, dependency scan clean of High/Critical).
- [ ] Seeder data for the module exists for `local`, `staging` and `loadtest` profiles as described in `09 §6`.
- [ ] OpenAPI updated; API client regenerated; no TS type errors.
- [ ] Observability: logs, metrics and traces for new endpoints; dashboards and alerts updated.
- [ ] Accessibility: WCAG 2.2 AA on new screens (axe in Playwright, zero serious violations).
- [ ] Docs: module README and changelog updated.

## 8. Glossary

| Term | Meaning |
|---|---|
| Destination | Country a student wants to study in. Phase 1: UK only |
| Course | A specific programme at a university (e.g. MSc Data Science, full-time, Manchester campus) |
| Course intake | A start date instance of a course (e.g. Sept 2027) with deadlines |
| Requirement | Academic or English entry criterion attached to a course (optionally an intake) |
| Verified | A fact row whose `verified_at` is set by a University Data Manager with a `source_url` |
| Stale | A fact row whose `verified_at` is older than the destination's `staleness_days` setting (default 180) |
| CAS | Confirmation of Acceptance for Studies (UK) |
| Pre-CAS interview | University-run credibility interview before CAS issue |
| UKVI credibility interview | Home Office interview assessing genuine-student intent |
| Approved consultancy | `consultancies.status = 'approved'` and `is_active = true` |
| Sponsored listing | Paid placement, always labelled, never mixed into relevance score |
