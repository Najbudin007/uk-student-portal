# 15 — Tenancy, consultancy portal and university interview patterns

Version: 1.1 · Date: 2026-12-03 · Status: **Built, for review.** Builds on `11` (tenancy and billing), `12` (MVP) and `14` (evaluation pipeline).

## 1. Decisions

| # | Decision | Source |
|---|---|---|
| D-15.1 | Build the **super-admin side first**. The consultancy (partner) portal comes later. | Product owner, 2026-12-02 |
| D-15.2 | Accept the `11` defaults. D-1: a student has at most one active consultancy. D-2: scores, red flags and transcripts are shared with the consultancy with consent; recordings only if the student opts in. D-4: every student gets one free demo. D-6: students and consultancies can both pay. Revenue is reported per tenant; there is no commission payout yet. | Product owner, 2026-12-02 |
| D-15.3 | Each order and session stores the `consultancy_id` the student belonged to **at the time**. Revenue is never re-attributed when a student moves tenant. | Engineering, from rule 9 (auditability) |
| D-15.4 | Each university pattern is a **versioned interview template** (`family_key` plus `version`), so the interview engine needs no university-specific code. At most one published version exists per family. Sessions pin the version they started on. | Engineering |
| D-15.5 | Publishing a pattern requires a **verified source** linked to it and **four-eyes approval**: the approver must not be the person who submitted it. Setting: `interview.patterns.require_second_reviewer`, default on. | Engineering, from rule 18 and `12 §3.2` |
| D-15.6 | Build the consultancy portal (`apps/partner`) **without billing**. Pack buying, credit allocation and invoices wait until pack prices (D-5) and VAT details are decided; students keep paying for themselves. | Product owner, 2026-12-03 |
| D-15.7 | **Viewers** see dashboard numbers only, never individual students. `11 §3.1` says "read-only dashboards"; this is the narrowest reading. | Engineering |
| D-15.8 | Counsellor notes are private to the consultancy but are included in the student's own data export, because they are personal data about the student. | Engineering, from rule 10 and GDPR access rights |
| D-15.9 | **Consultancies are not charged.** There are no consultancy prices, packs or invoices; the portal is free for approved consultancies and only students pay. This replaces the "consultancies can pay" part of `11` D-6 and the billing wait in D-15.6. | Product owner, 2026-12-03 |

## 2. Tenancy for super admins

- **Tenant = consultancy** (`consultancies`). Statuses: applied, under_review, approved, suspended, rejected. Every status change is written to the append-only `consultancy_status_events` table with a reason.
- **Students join** with an 8-character invite code at `/join/{code}` or under Account › Consultancy. Joining records a consent of type `share_interview_data_with_consultancy` and lists exactly what will be shared. Leaving records a withdrawal; the student keeps all their history and credits (rule 10). Only approved consultancies accept joins.
- **Admin screens** (`apps/admin`):
  - **Consultancies** (`consultancies.manage`): list with active students, interviews and revenue; create; edit; approve, suspend or reject with a reason; rotate the invite code; per-tenant students and revenue.
  - **Students**: filter by tenant, or "Direct" for students with no consultancy. The detail page shows consultancy history and orders.
  - **Revenue** (`revenue.view`; the finance role has it):
    - gross, refunded and net revenue
    - paying students and average order
    - daily totals
    - totals by consultancy (including "Direct") and by provider
    - credits sold, used and refunded
    - demo-to-paid conversion
  - Revenue is computed only from orders confirmed with eSewa server-to-server (`App\Billing\Revenue`).

## 3. University interview patterns

### 3.1 What a pattern configures

| Area | Fields |
|---|---|
| Identity | university, interview type (Pre-CAS or UKVI), name, `interaction_style`: `ai_recorded` (one-way, CAS Shield style), `ai_live` (AI interviewer with follow-ups) or `human_simulation` (practice that copies a live human interview; it is labelled as a simulation) |
| Stages and sequence | ID check, intro text, questions, closing text; shuffle after the first question |
| Questions | topic slots with counts, drawn from the approved bank. The university's own approved questions are preferred. |
| Presentation and follow-up | show question text, show timer, spoken acknowledgements; interviewer name, role and tone; maximum follow-ups |
| Timing | think time, answer limit, expected minutes, platform |
| Evaluation | rubric (`code:version`); the backend still computes the scores (`14`) |
| Report | full or summary |
| Provenance | linked sources, each with `supports` (what it backs up); a guidance summary shown to students; assumptions (settings no source states) |

### 3.2 Staff workflow

1. **Draft:** create or edit the pattern (Admin › University patterns). Editing a non-draft version creates the next draft version.
2. **Sources:** link sources. Verify a source, or add counsellor input as a source, in Question bank.
3. **Submit:** submit for review.
4. **Verify:** a reviewer checks the pattern against a verified source of type official, student report or counsellor input.
5. **Approve:** a second person approves. This publishes the version and archives the previous one atomically.
6. **Students see only published, verified patterns.** Students choose their university first. If it isn't listed, they can request it; requests appear under Patterns › Requests, ranked by demand.

Adding a university is configuration only: add the university, create a pattern, then verify and approve it.

## 4. First-release patterns: research on 2026-12-02

All seven are seeded as **drafts**. Each source is **unverified** until a staff member reads it and verifies it. Every timing and question count marked "assumption" below is a placeholder that no source states. Confirm these with counsellors before approving.

| University | Style | Source | What is confirmed | Still unverified |
|---|---|---|---|---|
| UEL | AI, recorded (CAS Shield) | uel.ac.uk student-visa page | Recorded pre-CAS interview, from search-engine extracts only | **The page returns HTTP 403 to automated reads. A person must open it and confirm the wording.** Timings 30 s / 120 s, 7 questions, ID check (assumptions) |
| Sunderland | AI, recorded (CAS Shield) | sunderland.ac.uk (extracts) | Credibility interview before CAS, from search-engine extracts | **The credibility page has moved and the old URLs return 404. Staff must find the current page.** Timings and count (assumptions) |
| BPP | Human (Teams), simulated | bpp.com, applying-for-a-visa page | Live credibility interview on Microsoft Teams; passport ready, stable internet, quiet space | 150 s answers; 6 questions plus up to 3 follow-ups (assumptions) |
| York St John | AI, recorded (CAS Shield) | yorksj.ac.uk, preparing-for-CAS page | CAS Shield pre-CAS interview | Read partly through an automated summary; a person must confirm the wording. Timings and count (assumptions) |
| Lancashire | AI, recorded (CAS Shield) | lancashire.ac.uk CAS Shield guide; visa-advice page | CAS Shield recorded interview. The university interview differs from the UKVI one. | Timings and count (assumptions). The visa-advice headings are used for topic coverage only. |
| Wolverhampton | AI, recorded | wlv.ac.uk international FAQs | Interview required for applicants from listed countries | **No format, timings or questions published.** The recorded format itself is an assumption. |
| UWS | Human, simulated (UKVI type) | UWS UKVI credibility interview guide, Version 01/26 (PDF) | Live UKVI video interview; 8 areas with 12 example questions | 150 s answers; 8 questions plus up to 4 follow-ups (assumptions) |

The 25 university-specific questions seeded with these patterns are **in_review**. They are labelled with their source and are never marked "reported as asked" until a verified source of an asked type supports them (rule 18).

## 5. Deviations and limits

- There is no commission or payout calculation (D-15.2), and no consultancy billing: consultancies are not charged (D-15.9).
- `human_simulation` uses the same AI interviewer engine with a human-style script and tone. It is always labelled as a simulation and never claims a person is present.
- UEL, Sunderland and York St John wording was not read directly. An automated attempt to get past UEL's block was deliberately not made; a person must check these pages.

## 6. Consultancy portal (`apps/partner`)

Built 2026-12-03. Runs on its own domain (dev port 3102) and talks only to `/api/v1/partner/*`.

### 6.1 Access

- **Invite-only.** Staff invite a consultancy's first owner from Admin › Consultancies (once the consultancy is approved). Owners invite their team.
- The invite email and the inviter's screen carry a one-time link, valid for 7 days. Only its SHA-256 hash is stored.
- Accepting the invite means choosing a password (at least 12 characters, letters and numbers) and agreeing to the terms. The page also shows the independence statement.
- At first sign-in the user must set up an authenticator app. The QR code is drawn in the browser.
- Sign-in reuses the staff flow: email, password, then a TOTP code. It has the same lockout (5 failures in 15 minutes) and the same replay protection.
- **Tokens:**
  - Partner users are `users.type = 'consultancy_user'`.
  - Their tokens carry the abilities `partner` and `cid:{consultancy_id}`. A partner token is rejected on admin and student routes, and the reverse.
  - A partner's MFA challenge can't be completed on the staff endpoint.
  - Someone in several consultancies picks one at a time; switching issues a new token family.
- **Every request** re-checks that:
  - the user is still an active member, and
  - the consultancy is still `approved`.
- **Suspension** locks the team out on their next request and on token refresh. Removing a member revokes their tokens for that consultancy.

### 6.2 Roles (11 §3.1)

| Role | Dashboard | Students and reports | Notes | Assign students | Team, invite code, logo |
|---|---|---|---|---|---|
| Owner | All students | All consented students | Write; delete any | Yes | Manage |
| Counsellor | Assigned students | Assigned students only | Write; delete own | No | View team and invite link |
| Viewer | All students (numbers only) | No | No | No | View |

A consultancy always keeps at least one owner (409 `last_owner`).

### 6.3 What a consultancy sees (rule 10, D-2)

- **Only students with an active link that carries a sharing consent.** Leaving ends the link and records the withdrawal; the student disappears on the next request.
- **Shared by default:** scores, readiness, red flags, feedback and transcripts.
- **Opt-in at join:**
  - interviews from before joining (`share_history`)
  - recordings (`share_recordings`); playback is a signed URL valid at most 5 minutes, and every view is audit-logged
- **Never shared:** phone numbers and email addresses.
- Reports are the student's own report (`ReportBuilder`, student view), labelled "AI estimate", with the independence statement.
- **Dashboard:**
  - active and new students, and interviews taken
  - average latest score
  - readiness split
  - red-flag hotspots: the share of evaluated students with each flag type
- Viewing a student, a report or a recording is audit-logged.

### 6.4 Tenant isolation (11 §3, acceptance #5)

1. Every partner query filters by the caller's consultancy, through `App\Partner\Visibility`. Another tenant's student, session or note returns **404**, not 403.
2. Roles are checked by the `partner.role` middleware and in `Visibility`.
3. **PostgreSQL row-level security** covers `student_consultancy_links`, `consultancy_members`, `consultancy_team_invites` and `counsellor_notes`. The policies use `FORCE ROW LEVEL SECURITY`.
   - Partner requests set `app.consultancy_id`, so a query that forgets its tenant filter still can't read or write another tenant's rows.
   - Requests that don't set it (students, staff, jobs) are unaffected.
   - **Production must connect as a non-superuser role without `BYPASSRLS`.** The local dev and test clusters connect as `postgres`, a superuser, so the RLS test switches to an ordinary role.

### 6.5 Branding (D-11)

- Owners can upload a logo: PNG, JPEG or WebP, at most 300 KB, between 32 and 2000 px. The bytes are checked, not the declared type.
- It is served publicly at `/api/v1/consultancies/{id}/logo`, and only for approved consultancies.
- Students see it on their dashboard ("In partnership with …"), on the join screen and on their account page.
- A student who opens a different consultancy's invite link is offered a switch. The page states that their current consultancy will stop seeing their interviews.

### 6.6 Not built yet

- Bulk SMS or CSV invites

Consultancy credits, billing and invoices are not planned: consultancies are not charged (D-15.9).
- Self-serve consultancy applications (staff create consultancies)
- Counsellor comments visible to students

### 6.7 Tests

- `tests/Feature/Partner/PartnerPortalTest.php` (8 tests):
  - onboarding
  - audience separation
  - consent visibility and leaving
  - opt-in history and recordings
  - roles and notes
  - RLS as a non-superuser
  - suspension
  - invite code and logo
- `tests/e2e/specs/partner.spec.ts` (needs `ADMIN_URL`, `PARTNER_URL` and `E2E_STAFF_*`). It runs the whole loop across the three apps in a real browser, and checks that the admin Consultancies, Revenue, Patterns and Students pages load through the admin proxy.

