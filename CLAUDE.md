# CLAUDE.md — InterviewReady AI (UK student portal)

Before implementing any module, read `docs/spec/00-README.md` and that module's own spec file in `docs/spec/`. If the spec is silent or contradictory, stop and ask; don't invent business rules.

Work one module at a time, in the build order in `docs/spec/00-README.md` §5. A module is done only when its Definition of Done (§7) passes: tests, smoke, load, security and seeders.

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


## 6. Conventions

- **Monorepo** (pnpm workspaces + Turborepo for JS; Composer for Laravel; uv/Poetry for Python):
  ```
  apps/web            Next.js 15 (App Router) — student portal (public + authenticated)
  apps/admin          Next.js — admin dashboard (separate deploy, separate domain)
  apps/partner        Next.js — consultancy/counsellor portal (Phase 4–5)
  services/core-api   Laravel 11 (PHP 8.3)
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


## Auth and UI quick rules
- Students sign in only by phone + SMS OTP or Google OAuth2. No student passwords. Staff use email + password + MFA. See `docs/spec/04-phase1-student-portal.md` §3.
- UI must follow `docs/spec/10-ui-ux.md`: mobile-first, components from `packages/ui`, verified/AI/sponsored labels always visible.
