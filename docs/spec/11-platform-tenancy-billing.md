# 11 — Platform: Consultancy Tenancy, Acquisition, Entitlements and Payments (eSewa / Khalti)

Status: **Draft — open decisions marked `D-n` need product sign-off before build.** Supersedes the phase placement in `00 §5` for the consultancy portal and payments: the AI mock interview is now the Phase 1 core product, and the business around it (consultancies, free demo, paid interviews, payments, referrals) ships with it.

Flags: `phase1.platform`, `phase1.payments`, `phase1.referrals`.

---

## 1. Business model (as briefed)

- The AI mock interview for UK university applicants (Bachelor's and Master's) is the core product. IELTS, PTE and university comparison are Phase 2.
- **Hundreds of consultancies** partner with us. Each consultancy brings its students onto the platform.
- Students also arrive **solo**: organic (found the website), **promotional campaigns**, or **referred** by another user.
- Every consultancy student gets **one free demo mock interview**. **University-specific interviews**, simulated like the real one for that university, are **paid**.
- Payments in Nepal via **eSewa** and **Khalti** (currency NPR).
- A **referral bonus** rewards users who bring new users.
- A **mobile app** follows later. It uses the same `/api/v1` API as the web app.

## 2. Apps and logins

| App | Users | Login | Notes |
|---|---|---|---|
| `apps/web` | Students | Phone + SMS OTP, or Google (`03 §5`) | Existing student portal + interview room |
| `apps/partner` | Consultancy owner, counsellors, staff | Email + password + MFA (TOTP), invite-only | **Moved from Phase 5 to Phase 1** |
| `apps/admin` | Platform staff (super admin, finance, support, content) | Email + password + mandatory MFA, optional IP allow-list | Existing plan (`05`) plus §9 below |
| Mobile (later) | Students | Same as web; tokens instead of cookies | Same `/api/v1` endpoints |

One `users` table, three guards (`api` for students, `partner`, `admin`), separate session/token audiences so a partner token can never call admin routes and vice versa. Web uses the Next.js BFF with httpOnly cookies. Mobile uses Sanctum personal access tokens (15-min access + 30-day rotating refresh, per `03 §5`).

## 3. Tenancy model

**Shared database, row-level tenancy** (`consultancy_id` on every tenant-owned row). Recommended over database-per-tenant: hundreds of tenants of very different sizes, one schema to migrate, cross-tenant analytics for admins, cheap onboarding.

Enforcement in three layers (all MUST):
1. **Global scope** `ConsultancyTenantScope` applied by middleware on the `partner` guard. Every tenant-owned model filters by the caller's active `consultancy_id`.
2. **Policies** check membership and role on every action (`03 §7` matrix, extended with the partner roles below).
3. **PostgreSQL Row-Level Security** on the tenant-owned tables as defence in depth. The app sets `SET LOCAL app.consultancy_id = ?` per request/transaction, and a policy rejects rows from other tenants even if a query forgets the scope. Admin and system jobs use a role with `BYPASSRLS`.

A partner user can belong to several consultancies (rare). The active tenant is chosen at login and carried in the token claim `cid`, and switching tenants issues a new token.

### 3.1 Partner roles (guard `partner`, scoped by `consultancy_id`)
| Role | Can |
|---|---|
| `consultancy_owner` | Everything in their consultancy: staff, billing, credit purchases, invites, branding, all students |
| `consultancy_counsellor` | Invite students, view and comment on **assigned** students' interviews, allocate credits if the owner allows |
| `consultancy_viewer` | Read-only dashboards |

Partner users can never change their consultancy's approval status, commission terms or pricing, or see students of another consultancy.

### 3.2 Consultancy lifecycle
`applied → under_review → approved → suspended | rejected` (reuses `consultancy_status`, `consultancy_approvals` audit table in `02 §7`).
- **Self-serve application** from the partner site (company name, PAN/VAT number, registration certificate, contact, office address) → admin review → approval email with an owner invite.
- Suspended consultancies: staff can't log in. Their students keep their account, history and remaining credits (rule 10). New invites stop working.

## 4. Students, acquisition and attribution

### 4.1 Channels
| `acquisition_channel` | How | Stored |
|---|---|---|
| `consultancy` | Consultancy invite link `/{locale}/join/{code}`, consultancy code at sign-up, or bulk CSV / phone-number invite (SMS) | `consultancy_id`, `invite_id` |
| `organic` | Signed up directly | UTM params / referrer URL if present |
| `campaign` | Promo code or campaign link (`?utm_campaign=…&promo=…`) | `campaign_id`, `promo_code_id` |
| `referral` | Another user's referral link/code | `referrer_user_id`, `referral_id` |

First-touch attribution is written once at sign-up to `user_acquisitions` and never overwritten. Later touches (e.g. a solo student who later joins a consultancy) go to `user_attribution_events`.

### 4.2 Student ↔ consultancy link
- `student_consultancy_links (student_id, consultancy_id, status active|ended, source, consent_id, started_at, ended_at)`. **D-1:** one active consultancy per student at a time (proposed) or many.
- Joining through a consultancy shows a **consent screen** naming the consultancy and exactly what it will see (interview reports, scores, transcripts, recordings?). The consent is recorded in `consents` (`type='share_interview_data_with_consultancy'`). This keeps rule 10: the student owns the data, and the consultancy sees it **because of the consent**, not because of the link. Revoking consent hides history from the consultancy immediately. **D-2** decides what the consultancy can see by default.
- A solo student can later join a consultancy (invite or code). Their past interviews become visible only if they tick "share my previous interviews too".
- Leaving or switching consultancy ends the link. Credits **allocated by** the old consultancy and still unused: **D-3** (return to the consultancy, proposed, or stay with the student).

## 5. Interview products and entitlements

### 5.1 Products
| Product | What it is | Price |
|---|---|---|
| `demo` | One general mock interview (the existing warm-up or general Pre-CAS format, not university-specific) | Free, **one per student lifetime** (D-4: consultancy students only, or every student) |
| `university_interview` | A mock built for a specific university's real format: platform (recorded vs live), number of questions, think/answer timings, ID check, that university's known question themes, interviewer persona | Paid per interview (D-5 price) |
| `bundle_n` | N university interviews at a discount | Paid (D-5) |
| `consultancy_pack_n` | N credits bought by a consultancy to allocate to its students | Paid by consultancy (D-6) |

University-specific formats live in `university_interview_profiles` (destination-scoped, rule 7): `university_id`, `interview_type_id`, `platform` (`cas_shield`, `enroly`, `live_teams`, …), `question_count`, `prep_seconds`, `answer_seconds`, `max_follow_ups`, `id_check`, `question_set_id`, `source_note`, `verified_at`, `verified_by`, `status`. Content managers maintain them, and they are verified like any other fact (rule 4).

### 5.2 Credits ledger (single source of truth for "can this student start an interview?")
Append-only `credit_ledger` rows, never updated:
```
credit_ledger (id, public_id, holder_type 'student'|'consultancy', holder_id, product_code, delta INT,  -- +grant / -consume
               reason 'free_demo'|'purchase'|'consultancy_allocation'|'referral_bonus'|'promo'|'admin_adjustment'|'refund'|'session_start'|'session_refund'|'expiry',
               order_id FK NULL, session_id FK NULL, allocation_id FK NULL, referral_id FK NULL, promo_redemption_id FK NULL,
               expires_at TIMESTAMPTZ NULL, idempotency_key VARCHAR(80) UNIQUE, created_by, created_at)
```
- Balance per `(holder, product_code)` = `SUM(delta)` over unexpired rows. A cached balance table (`credit_balances`) is updated in the same transaction (`SELECT … FOR UPDATE`) so concurrent starts can't overspend.
- **Starting** an interview (`POST /api/v1/interviews`) atomically consumes one credit of the right product, or uses the free demo grant if unused. With no credit it returns `402 payment_required` with purchase options.
- **Technical failure refund**: if a session ends with `failed` (AI outage, our error) or the student answered fewer than 2 questions because of a platform fault, a `session_refund` row restores the credit automatically. Abandoned sessions are not refunded (D-7: confirm).
- The free demo grant is written at sign-up (or when the student joins a consultancy, depending on D-4), with `idempotency_key = 'free_demo:{user_id}'` so it can never be granted twice. Device/phone fingerprint checks stop repeat sign-ups farming demos (§7.3).
- Consultancy allocation: the consultancy's pack balance → `-1` on the consultancy, `+1` on the student, linked by `credit_allocations`.

## 6. Payments: eSewa and Khalti

Currency **NPR**, stored in paisa (`amount_minor`, rule 11). Prices live in `prices (product_code, currency, amount_minor, active_from, active_to, audience 'student'|'consultancy')` so price changes never alter past orders.

### 6.1 Order model
```
orders (id, public_id, buyer_type 'student'|'consultancy', buyer_id, status 'pending'|'paid'|'failed'|'expired'|'refunded'|'partially_refunded',
        subtotal_minor, discount_minor, total_minor, currency, promo_redemption_id NULL, idempotency_key UNIQUE, expires_at, paid_at, created_at, updated_at)
order_items (id, order_id, product_code, quantity, unit_amount_minor, university_id NULL)
payment_attempts (id, public_id, order_id, provider 'esewa'|'khalti', provider_ref VARCHAR(191) NULL UNIQUE,  -- khalti pidx / esewa transaction_uuid
                  amount_minor, status 'initiated'|'completed'|'pending'|'failed'|'expired'|'refunded', raw_request JSONB, raw_response JSONB, verified_at, created_at, updated_at)
payment_webhook_events (existing, 02 §8)  -- every callback/redirect payload, deduplicated
refunds (id, order_id, payment_attempt_id, amount_minor, reason, provider_ref, status, created_by, created_at)
```

### 6.2 Flow (same for web and mobile)
1. `POST /api/v1/orders` (header `Idempotency-Key`) `{items:[{product_code, quantity, university_id?}], promo_code?}` → order `pending` with server-computed total. The client never sends prices.
2. `POST /api/v1/orders/{id}/checkout` `{provider: "khalti"|"esewa", return_platform: "web"|"mobile"}` → creates a `payment_attempt` and returns what the client needs:
   - **Khalti**: server calls `POST https://khalti.com/api/v2/epayment/initiate/` (sandbox `dev.khalti.com`) with `Authorization: Key <secret>`, `amount` in paisa (min 1000), `purchase_order_id = attempt.public_id`, `return_url` = our API callback. Returns `{redirect_url: payment_url}`. The `pidx` is stored as `provider_ref`.
   - **eSewa ePay v2**: server builds the signed form: `total_amount`, `transaction_uuid = attempt.public_id`, `product_code`, `success_url`, `failure_url`, `signed_field_names=total_amount,transaction_uuid,product_code`, `signature = base64(HMAC-SHA256(secret, "total_amount=…,transaction_uuid=…,product_code=…"))`. Returns `{form_action: "https://epay.esewa.com.np/api/epay/main/v2/form", fields: {...}}` (UAT `rc-epay.esewa.com.np`). The client auto-submits the form (web) or opens it in an in-app browser / eSewa SDK (mobile).
3. **Callback**: `GET /api/v1/payments/{provider}/return?...` (provider redirect).
   - Store the raw payload in `payment_webhook_events` (dedupe on provider ref + status).
   - **Never trust the redirect.** Verify server-to-server: Khalti `POST /epayment/lookup/ {pidx}`; for eSewa, check the response signature, then call the transaction status API (`product_code`, `total_amount`, `transaction_uuid`). Hosts per eSewa's current docs, confirmed at integration time.
   - Success only if provider status is **`Completed`/`COMPLETE`**, the amount equals `order.total_minor`, and the ref matches the attempt. Otherwise mark failed or keep pending.
   - In **one DB transaction**: attempt `completed` → order `paid` → credit ledger grants (idempotency key `order:{id}:item:{n}`) → referral/promo side effects. Then redirect the browser to `apps/web/payments/{order}/result` (or deep link `app://payments/{order}` for mobile).
4. **Reconciliation job** every 5 min: attempts `initiated`/`pending` older than 10 min → provider lookup → settle. After expiry (Khalti links 60 min), mark `expired`.
5. **Refunds**: eSewa and Khalti refunds are done in the merchant portal. Finance admin records the refund in `apps/admin` (`refunds` row + ledger reversal of unused credits). Credits already used are not reversible (D-8: confirm policy).

Security: secrets in the secret manager. Amount-tampering, replay and double-callback tests are mandatory (`09 §5`). Only `finance_admin`/`super_admin` see payment details.

## 7. Referrals and promotions

### 7.1 Referral programme (D-9 for reward values)
- Every student gets a referral code and link (`/r/{code}`).
- Referee signs up with the code → `referrals (referrer_id, referee_id, status pending|qualified|rewarded|rejected, qualified_at, reward_ledger_ids)`.
- **Qualifying event** (proposed): the referee's **first paid order**. Rewarding on sign-up alone invites fake accounts.
- Reward (proposed): referrer gets **1 university interview credit** per qualified referral, referee gets **a discount on their first purchase**. Cap per referrer per month (e.g. 10).
- Can consultancies refer other consultancies? (D-10, proposed: yes, with a credit-pack bonus.)

### 7.2 Promotions
`campaigns (id, name, channel 'facebook'|'tiktok'|'instagram'|'google'|'event'|'other', starts_at, ends_at, budget_note)` and
`promo_codes (code UNIQUE, campaign_id, type 'percent'|'fixed'|'free_credits', value, product_codes[], max_redemptions, per_user_limit, min_order_minor, starts_at, ends_at, audience 'all'|'new_users'|'consultancy:{id}', is_active)` →
`promo_redemptions (promo_code_id, user_id, order_id NULL, created_at, UNIQUE(promo_code_id, user_id) when per_user_limit=1)`.

### 7.3 Abuse controls
- One account per verified phone. Free demo and referral rewards are keyed to the verified phone, not the account.
- Device fingerprint + IP velocity on sign-ups with a referral or promo. Flagged referrals go to `pending_review` in admin.
- Self-referral (same phone, device or payment account) is rejected.

## 8. Consultancy portal (`apps/partner`) — Phase 1 scope
- **Dashboard**: students invited / joined / active, interviews taken, average readiness, red-flag hotspots (e.g. "38% of your students misstate tuition"), credits balance.
- **Students**: list (only consented), filter by intake, university, readiness. Student detail: interview history, scores, red flags, transcripts (and recordings if D-2 allows), counsellor notes.
- **Invite**: personal invite link and QR code, consultancy code, bulk phone CSV (SMS invite), invite status.
- **Credits & billing**: buy packs (eSewa/Khalti), allocate credits to students, usage history, invoices (PDF, VAT details).
- **Team**: invite staff, assign roles and students to counsellors.
- **Branding (D-11)**: consultancy logo on their students' dashboard ("In partnership with …").

## 9. Admin (`apps/admin`) additions
Consultancies (applications, approval, suspension, pack pricing overrides), students (search, acquisition source, credits, impersonate read-only), orders and payments (status, reconciliation, refunds), credit ledger (adjustments with reason, audit-logged), referrals (review queue), campaigns and promo codes, university interview profiles and question sets, AI config and cost per interview, analytics (sign-ups by channel, demo → paid conversion, revenue by provider, consultancy leaderboard).

## 10. API surface (`/api/v1`, used by web and the future mobile app)

All follow `01 §3` (envelope, errors, cursor pagination, `Idempotency-Key` on money-creating POSTs, ULID public ids). Partner routes live under `/api/v1/partner/*` (guard `partner`), admin under `/api/v1/admin/*` (guard `admin`).

```
# auth (students)
POST /auth/otp/request   POST /auth/otp/verify   POST /auth/google   POST /auth/refresh   POST /auth/logout
GET  /me   PATCH /me   GET /me/acquisition

# interviews
GET  /interview-types?country=GB
GET  /universities/{id}/interview-profile
GET  /me/application-profile         PUT /me/application-profile
POST /interviews {product_code, interview_type, university_id?, answer_mode}   → 201 | 402 payment_required
POST /interviews/{id}/plan   POST /interviews/{id}/turns   POST /interviews/{id}/end
POST /interviews/{id}/session-token  (voice stream)   POST /interviews/{id}/recordings/presign
GET  /interviews   GET /interviews/{id}   GET /interviews/{id}/report   DELETE /interviews/{id}/recordings
GET  /me/interview-progress

# entitlements, orders, payments
GET  /me/credits   GET /products?audience=student
POST /orders   GET /orders/{id}   POST /orders/{id}/checkout
GET  /payments/khalti/return   GET /payments/esewa/success   GET /payments/esewa/failure

# referrals and promos
GET  /me/referral   GET /me/referrals   POST /promo-codes/validate

# consultancy link
GET  /join/{code}   POST /join/{code}/accept {consents}   DELETE /me/consultancy   PATCH /me/consents/{id}

# partner (consultancy)
POST /partner/auth/login   POST /partner/auth/mfa   GET /partner/dashboard
GET  /partner/students   GET /partner/students/{id}   GET /partner/students/{id}/interviews/{iid}
POST /partner/invites   POST /partner/invites/bulk   GET /partner/invites
GET  /partner/credits   POST /partner/allocations   POST /partner/orders   POST /partner/orders/{id}/checkout
GET  /partner/team   POST /partner/team/invites   PATCH /partner/team/{user}

# admin
/admin/consultancies[/{id}/approve|suspend]  /admin/students  /admin/orders  /admin/refunds  /admin/credit-adjustments
/admin/referrals  /admin/campaigns  /admin/promo-codes  /admin/university-interview-profiles  /admin/question-sets  /admin/analytics/*
```
Mobile-specific: no cookies (Bearer tokens), push token registration `POST /me/devices`, deep-link return URLs for payments, `X-App-Version` header with a minimum-version check (`426 upgrade_required`).

## 11. Changes to existing rules and spec
- **Rule 10 stays.** The consultancy link plus an explicit consent record is what grants visibility; tests in `03 §7` gain "consultancy without consent → 404".
- `03 §1`: add partner roles `consultancy_owner`, `consultancy_counsellor`, `consultancy_viewer` (replace `consultancy_admin`/`consultancy_staff`).
- `07 §1.6` quota (`402 quota_exceeded`) is replaced by the credit ledger (`402 payment_required`).
- `08` Stripe references → eSewa/Khalti for NPR. Stripe/card is kept as a later option for other currencies.

## 12. Acceptance criteria (selection)
1. A student can never hold more than one `free_demo` grant (concurrent sign-up and join requests, replayed requests).
2. 100 concurrent `POST /interviews` with a balance of 1 → exactly one 201, ninety-nine 402.
3. Khalti/eSewa redirect with `status=Completed` but lookup `Pending`/amount mismatch → no credits granted.
4. Replayed callback → credits granted once.
5. Consultancy A user requesting Consultancy B's student, invite, order or ledger row → 404 at API and blocked by RLS in a raw query test.
6. Revoking consent removes the student from the consultancy's list within one request.
7. Referral rewarded only after the qualifying event; self-referral rejected.
8. Every money and credit change appears in `audit_logs` with actor and reason.

## 13. Open decisions
| # | Decision | Proposed default |
|---|---|---|
| D-1 | Can a student be linked to more than one consultancy at once? | No, one active link |
| D-2 | What a consultancy sees by default (with consent) | Scores, red flags, transcripts. Recordings only if the student opts in |
| D-3 | Unused allocated credits when a student leaves a consultancy | Return to the consultancy |
| D-4 | Who gets the free demo | Every student once (consultancy or solo) |
| D-5 | Prices (NPR) for a university interview and bundles | — |
| D-6 | Who pays for university interviews: student, consultancy, or both | Both: students pay directly, consultancies may buy packs |
| D-7 | Refund a credit for an abandoned (student-ended) session | No; only platform failures |
| D-8 | Cash refund policy | Only for unused credits, within 7 days |
| D-9 | Referral reward values and qualifying event | 1 credit to referrer after referee's first payment; discount for referee |
| D-10 | Consultancy-to-consultancy referrals | Yes, pack bonus |
| D-11 | Consultancy branding on student screens | Logo + "In partnership with" only |
| D-12 | Credit expiry | 12 months from purchase |
