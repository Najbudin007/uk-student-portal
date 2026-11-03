# 03 — RBAC, Tenancy and Security

## 1. Roles

Seeded in Phase 1 even if their screens ship later. Guard names: `api` (students/partners) and `admin` (staff).

| Role | Guard | Scope | Purpose |
|---|---|---|---|
| `student` | api | self | Default for sign-ups |
| `super_admin` | admin | global | Everything, incl. role management, AI config, payments config |
| `university_data_manager` | admin | global (optionally per country via `country_ids` attribute) | Universities, campuses, courses, intakes, fees, requirements, accommodation, scholarships, imports, verification |
| `consultancy_manager` | admin | global | Consultancy approval, profiles, recommendation rules, sponsored placements, leads |
| `support_staff` | admin | global | Read users/bookings, handle data reports and disputes, cannot change money or approvals |
| `content_manager` | admin | global | IELTS/PTE question banks, interview templates, knowledge docs (Phase 3) |
| `finance_admin` | admin | global | Refunds, payouts, payment reports (Phase 4) |
| `counsellor` | api | own counsellor record (+ consultancy if attached) | Availability, bookings, profile |
| `consultancy_admin` | api | one consultancy (`model_has_roles.consultancy_id`) | Consultancy portal (Phase 5) |
| `consultancy_staff` | api | one consultancy | Leads and bookings of that consultancy (Phase 5) |

A user may hold multiple roles. `super_admin` bypasses policies via `Gate::before`, but every action is still audit-logged.

## 2. Permission catalogue

Format `resource.action`. All seeded in Phase 1.

```
universities.view_any   universities.view   universities.create   universities.update   universities.publish   universities.delete
courses.*               course_fees.*        course_requirements.*  course_intakes.*      accommodation.*   scholarships.*
data_imports.create     data_imports.apply   data_imports.rollback
data_verification.verify   data_change_requests.review   data_reports.resolve
users.view_any  users.view  users.update  users.suspend  users.impersonate  users.export  users.erase
roles.manage
consultancies.view_any  consultancies.create  consultancies.update  consultancies.approve  consultancies.suspend  consultancies.delete
counsellors.*  recommendation_rules.manage  sponsored_placements.manage  leads.view_any
bookings.view_any  bookings.update  bookings.refund  disputes.resolve
exam_content.manage  interview_content.manage  ai_config.manage  ai_logs.view
analytics.view  feature_flags.manage  countries.manage  audit_logs.view
```

## 3. Permission matrix (admin roles)

| Permission group | super_admin | university_data_manager | consultancy_manager | support_staff | content_manager | finance_admin |
|---|---|---|---|---|---|---|
| universities/courses/fees/requirements/intakes/accommodation/scholarships CRUD | ✓ | ✓ | – | view | – | – |
| publish + verify facts | ✓ | ✓ | – | – | – | – |
| data imports apply/rollback | ✓ | ✓ | – | – | – | – |
| data reports resolve | ✓ | ✓ | – | ✓ (triage only) | – | – |
| consultancies CRUD | ✓ | – | ✓ | view | – | – |
| consultancies approve/suspend | ✓ | – | ✓ | – | – | – |
| recommendation rules, sponsored placements | ✓ | – | ✓ | – | – | – |
| counsellors CRUD | ✓ | – | ✓ | view | – | – |
| bookings view | ✓ | – | ✓ | ✓ | – | ✓ |
| refunds | ✓ | – | – | – | – | ✓ |
| disputes resolve | ✓ | – | ✓ | ✓ | – | ✓ |
| exam / interview content | ✓ | – | – | – | ✓ | – |
| AI config (models, prompts, policies) | ✓ | – | – | – | – | – |
| users view | ✓ | – | – | ✓ | – | ✓ |
| users suspend | ✓ | – | – | ✓ | – | – |
| users impersonate (read-only, logged, banner) | ✓ | – | – | ✓ (needs reason) | – | – |
| users erase / export | ✓ | – | – | – | – | – |
| roles manage, countries, feature flags | ✓ | – | – | – | – | – |
| analytics | ✓ | own area | own area | – | own area | ✓ |
| audit logs | ✓ | – | – | – | – | – |

## 4. Ownership and tenancy rules

- **Students** can read/write only rows where `user_id = auth()->id()` (profiles, preferences, scores, shortlists, attempts, sessions, bookings). Enforced in policies **and** in query scopes (`->whereBelongsTo($user)`), so a missing policy can't leak data.
- **Consultancy users** see only rows where `consultancy_id ∈ their consultancy memberships`. Implement as a global scope `ConsultancyTenantScope` on consultancy-owned models, activated by middleware when guard = partner.
- A consultancy sees a student's data only via `consultancy_leads` or `consultation_bookings` **and** a matching `consents` row (`type='share_profile_with_consultancy'`, `granted=true`, not revoked). Revoking consent removes access immediately (cache-busted).
- **Counsellors** see bookings where `counsellor_id = their counsellor`.
- IDOR protection: all route model binding uses `public_id`; policies always check ownership.

## 5. Authentication

| Flow | Rules |
|---|---|
| Student sign-in / sign-up | **Phone number + SMS OTP** (WhatsApp optional channel) or **Google OAuth2** (Authorization Code + PKCE on web, native ID token on mobile). No student passwords. Same flow creates the account if new; new users then complete name, country and terms. Full rules in `04 §3.4` |
| Tokens | Access token (15 min) + refresh token (30 days, rotating, reuse detection revokes family). Web: httpOnly, Secure, SameSite=Lax cookies via BFF |
| Google | Verify ID token signature (JWKS), `aud`, `iss`, `exp`, `email_verified`. Link to an existing account only by `social_accounts` match or verified-email match. Apple added with mobile apps |
| OTP lockout | 5 wrong codes per challenge → locked; 10 per phone per hour → phone locked 1 h; send limits and CAPTCHA per `04 §3.4`; SMS-pumping protection via per-country budgets |
| Sensitive actions | Phone change, Google unlink, account deletion, data export need a fresh OTP or Google re-auth within 5 min |
| Recovery | Lost phone and no Google link → support-led recovery with identity check, `users.impersonate`-level audit, 24 h cooling-off before the new number becomes active |
| Staff (admin) login | Email + password (min 12 chars, breached-password check) + **mandatory MFA**. Separate admin app and guard; **MFA mandatory** (TOTP or WebAuthn); session 8 h idle 30 min; optional IP allow-list |
| Logout | Revokes current refresh token; "log out all devices" revokes all |

## 6. Security controls (all phases)

- TLS 1.2+ everywhere; HSTS preload; secure cookies.
- CSP with nonces on Next.js; `frame-ancestors 'none'`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`.
- CSRF: BFF uses SameSite cookies + double-submit token on mutations.
- Input validation via FormRequests (server) and Zod (client). Never trust client.
- Output encoding; rich text from admins sanitised with an allow-list (HTMLPurifier) before storage.
- SQL: Eloquent/query builder only; raw SQL must use bindings; lint rule bans string-concatenated SQL.
- File uploads: type sniffing, size limits (images 5 MB, CSV 20 MB, audio 25 MB), antivirus scan (ClamAV job) before use, stored private in object storage, served via 5-minute signed URLs.
- Secrets in a secret manager; rotated quarterly; no secrets in logs.
- Encryption at rest (DB, storage, backups). Field-level encryption (Laravel `encrypted` cast) for DOB, MFA secrets, passport numbers if ever collected.
- PII scrubbing before sending anything to LLM providers: strip email, phone, passport numbers; send `user_ref` hash instead of id. Provider configured for zero data retention where available.
- Prompt injection: AI tools that touch DB are read-only and parameterised; LLM output never becomes SQL; entity ids from LLM output are validated against the candidate set the backend supplied.
- Rate limits per `01 §2.6`; bot protection on auth and search abuse.
- Audit log every admin write, every approval/suspension, every refund, every impersonation, every role change, every consent change.
- Dependency scanning (Dependabot + `composer audit` + `pnpm audit` + `pip-audit`), container scanning (Trivy), SAST (Semgrep), secret scanning in CI.
- UK GDPR: lawful basis recorded; DSAR export (`users.export`) within 30 days; erasure job; cookie consent banner; data processing register; DPAs with AI providers and payment provider.
- Children: platform is 16+; DOB check if collected; under-16 sign-ups blocked.

## 7. Required authorisation tests (template)

For **every** endpoint, a Pest dataset test asserts:
1. Unauthenticated → 401 (unless public).
2. Authenticated without permission → 403.
3. Student A cannot read/modify Student B's resource → 404 (do not reveal existence).
4. Consultancy X user cannot see Consultancy Y data → 404.
5. Role with permission → 2xx.
6. Suspended user → 403 `account_suspended`.

A CI check fails if a route under `/api/v1` has no entry in `tests/Feature/Authorization/RouteMatrixTest.php`.
