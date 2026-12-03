# 16 — What's missing for production

Version: 1.1 · Date: 2026-12-03 · Status: **For review.** 1.1 records three decisions: consultancies are not charged, payments are non-refundable for now, and the eSewa live merchant is being obtained. Based on `main` at `21f2cb5`. Every gap below was checked in the code. Items marked **Decision** need the product owner; the rest are engineering work.

The software runs end to end today: sign-in, recorded interviews, the evaluation pipeline, reports, eSewa test payments, staff admin, tenancy, university patterns and the consultancy portal. It runs on a developer machine with test settings and empty AI keys. This document lists what stands between that and real students.

## 1. Summary

| # | Area | State today | Blocks |
|---|---|---|---|
| 1 | SMS for sign-in codes | Only a test sender exists | **Launch** |
| 2 | AI keys and a real end-to-end run | Keys empty; real run not done | **Launch** |
| 3 | Evaluation quality evidence | Calibration set too small; transcription accuracy not tested | **Launch** |
| 4 | Interview content | Pre-CAS can't be published; all 7 university patterns are drafts | **Launch** |
| 5 | Legal pages and data protection | Terms and Privacy links go nowhere; no processor agreements | **Launch** |
| 6 | Hosting and infrastructure | No production environment defined | **Launch** |
| 7 | Email, Google sign-in, CAPTCHA | Email only logs; Google origin not allowed; CAPTCHA off | **Launch** |
| 8 | Account recovery for staff and consultancies | No password reset or lost-authenticator process | **Launch** |
| 9 | Live payments | eSewa test merchant only (live merchant coming); payments non-refundable, which must be stated | **Taking money** |
| 10 | Quality gates (`00-README` §7) | No load tests, security scan, accessibility checks, API spec or staging | **Scale and sign-off** |
| 11 | Monitoring and operations | No error tracking, alerts or runbooks | **Launch** |
| 12 | Planned features not built | Khalti, debrief, and others | Later |

## 2. Launch blockers

### 2.1 SMS provider for sign-in codes

Students sign in only with phone and OTP, or Google (CLAUDE.md). `app/Auth/Otp/` contains only `TestOtpSender`, and `OTP_DRIVER` defaults to `test`. **No real student can sign in by phone.**

- **Decision:** choose an SMS provider that delivers reliably to Nepali mobile numbers, plus any other countries in `PhoneNumbers.php`.
- **Engineering:**
  - Implement `OtpSender` for that provider, with timeouts, delivery-failure handling and sender ID registration.
  - Add a provider-down alert.
  - Load-test the send limits.

### 2.2 AI keys and a real end-to-end run

Update 2026-12-03: the Deepgram key is set, and the evaluator can now use OpenAI (`AI_LLM_PROVIDER=openai`, D-14.5); a live OpenAI evaluation of a fixture answer passed the schema, evidence and guardrail checks first time. A full interview through Deepgram and the evaluator in the browser is still to be done, and so is a run on Anthropic once its key is added.

1. Add both keys to the secret store (not to files on servers).
2. Run the golden set through the calibration screen, then a full recorded interview through Deepgram and Claude.
3. Record cost per interview, latency and failure rate. `ai_usage_logs` stores per-call usage.

### 2.3 Evidence that the evaluation is trustworthy

The brief asked that AI scores be compared with counsellor scores **before launch** (`12 §8.5`).

- **Calibration set:** `14 §3` has 16 golden items written by the team, which are not counsellor scores. `12 §8.5.1` asks for 40 sessions, so **24 more are needed**, and counsellors must score them in Admin › Calibration.
- **Pass mark:** set the acceptable agreement between AI and counsellors (for example, the score difference and how often readiness bands match). **Decision.**
- **Transcription accuracy (M-5):** Deepgram is provisional until 30 recorded answers from Nepali, Indian and Nigerian English speakers are transcribed with a word error rate of 12% or less.

### 2.4 Interview content

- **Pre-CAS can't be published.** No approved `career_plans` or `academic_background` questions exist (`14 §5`, item 3). Fix it by answering `13 §8` question 1 (who published the practice-questions guide) or by adding sourced questions.
- **University patterns:** all 7 are drafts with unverified sources (`15 §4`). Each needs a source check and approval by a second reviewer. Three need a person to check them:
  - UEL: the page blocks automated reading.
  - Sunderland: the interview page has moved.
  - Wolverhampton: no format is published.
- **Questions:** the 25 university-specific questions are in review. The `13 §8` questions 2–4 (the Reddit reports, Bournemouth's UKVI guide, and the 5 platform questions) are still open.
- **Coverage target (M-7):** "the 10 universities your students apply to most". There are 7 so far. **Decision:** which 3 more.

### 2.5 Legal pages and data protection

The sign-up screen asks students to accept "Terms" and "Privacy Policy", but both links are `href="#"` (`apps/web/src/app/auth/finish/finish.tsx`). There are no legal pages in `apps/web`.

**Decision and legal review:**

- **Pages to write:** Terms of use, Privacy notice, and Consultancy terms (for `apps/partner`). The Privacy notice must cover:
  - what is collected
  - 90-day recording retention (M-4)
  - the processors (Anthropic and/or OpenAI, Deepgram, the SMS provider, eSewa, hosting)
  - consultancy sharing and how to withdraw
  - automated evaluation
  - data subject rights
- **Applicable law:** UK GDPR (M-13), because the applicants target the UK, and Nepal's Individual Privacy Act 2075 (2018). A short legal review should confirm both apply and what each requires.
- **Processor agreements** with Anthropic, OpenAI (if used) and Deepgram: student audio and transcripts leave the platform. Confirm their data-retention and training settings, and the international-transfer basis.
- **Required records:**
  - a DPIA, because the platform makes automated assessments of individuals
  - a record of processing activities
- **Minimum age:** decide whether under-18s may sign up. If so, set out the consent rules.
- **Consent versions:** bump the consent versions in `config/legal.php` when the final texts are published.

### 2.6 Hosting and infrastructure

`infra/` has only `docker/`. There is no Terraform, Kubernetes or other production definition, and no staging environment. `compose.yaml` is for local development.

| Need | Notes |
|---|---|
| Region | UK or EU (M-13) |
| Managed PostgreSQL 16 | Backups with point-in-time recovery and a **tested restore**. The app must connect as a **non-superuser role without `BYPASSRLS`**, or row-level security is skipped (`15 §6.4`). Give the `ai_service` role a real password; `infra/docker/postgres/init.sql` uses a development one. |
| Redis | Queue and cache. The scratch setup uses the database queue. |
| Private object storage | For recordings (`RECORDINGS_DISK=s3`): block public access, encrypt, and add a lifecycle rule backing up the 90-day retention. Consultancy logos also need durable storage (`PARTNER_LOGO_DISK`); today they use the local disk. |
| Processes | core-api (PHP-FPM or Octane behind a web server, not `artisan serve`), a queue worker, and the scheduler. The scheduler runs `users:erase-deleted` daily, `recordings:expire` every 15 minutes and `payments:reconcile` every 5 minutes. Also the AI service and the three Next.js apps. All must be supervised and restarted on failure. |
| Domains and TLS | Student site, admin (separate domain, optional IP allow-list per `11 §2`), consultancy portal, and API. Production builds use secure cookies, which need HTTPS. |
| Secrets | `APP_KEY`, the OTP pepper, AI keys, eSewa secret, SMS, mail, Turnstile, Google. Keep them in a secret manager, never in the repository. |
| Configuration | `APP_ENV=production` and `APP_DEBUG=false`. Set `PARTNER_URL`, `STUDENT_WEB_URL` and `ESEWA_SUCCESS_URL` to the real domains. |

### 2.7 Email, Google sign-in and CAPTCHA

- **Email:** `MAIL_MAILER=log`, so consultancy team invites are written to a log, not sent. Choose a transactional email provider, with SPF, DKIM and DMARC on the sending domain.
- **Google sign-in:** the Google client in `apps/web/.env.local` doesn't allow the site's origin, so the button fails. Create a production OAuth client with the real domains, and pass Google's verification if required.
- **CAPTCHA:** Cloudflare Turnstile is implemented (`app/Auth/Captcha.php`) but `CAPTCHA_DRIVER` defaults to `none`. Add the site key and secret, and switch it on.

### 2.8 Account recovery for staff and consultancy users

Staff and consultancy users sign in with password and authenticator. There is **no password reset and no way to recover a lost authenticator**. Staff accounts can only be created with `php artisan staff:create`.

- **Decision:** a self-serve reset (email link plus authenticator), or a support process where a super admin resets MFA after an identity check.
- **Engineering:**
  - Build the chosen flow and audit-log it.
  - Consider recovery codes at MFA enrolment.
  - Write down how the first super admin is created in production.

## 3. Before taking real money

| Item | State | Needed |
|---|---|---|
| eSewa live merchant | Public UAT merchant `EPAYTEST` only; test credentials are refused when `APP_ENV=production` (`14 §1`). **Decided:** the product owner is getting the live merchant account. | Live merchant code and secret from eSewa, production endpoints, and one real low-value payment and reconciliation test |
| Refund policy (M-12) | **Decided:** payments are non-refundable for now. Credits are still refunded automatically when an interview fails because of us. No cash-refund action is needed. | State "non-refundable" on the payment page before the student pays and in the Terms, with the automatic credit refund explained. Have it checked against consumer law in Nepal and the UK (§2.5). |
| Receipts and VAT | None | **Decision:** whether students need a tax receipt, then build it |
| Consultancy billing | **Decided:** consultancies are not charged (`15` D-15.9) | Nothing |
| Khalti | Not built (M-1: later) | When wanted |
| Payment monitoring | `payments:reconcile` runs every 5 minutes | Alert on orders stuck in pending and on reconciliation mismatches |

## 4. Quality gates not met yet (`00-README` §7)

| Gate | State | Needed |
|---|---|---|
| Load tests | No `tests/load` directory | k6 scripts for the targets in `09 §4`: sign-in, starting an interview, uploads and report reads. The AI pipeline needs a capacity test with mocked providers plus a small real-provider run. Also queue throughput while evaluating. |
| Security | `composer audit` runs in CI; nothing scans JS or Python dependencies | OWASP ZAP baseline with no High findings; `pnpm audit` and `pip-audit` in CI; a review of security headers and CSP on all three apps; an **external penetration test** of auth, tenant isolation and payments before launch |
| Coverage | Not measured | Measure it; 80% target on new backend code |
| Accessibility | Not tested automatically | axe in Playwright with zero serious violations (WCAG 2.2 AA) |
| API contract | No OpenAPI spec; `packages/api-client` not generated | Generate OpenAPI from Laravel, commit it, and generate the client in CI |
| End-to-end in CI | Playwright runs locally only | Run the Playwright suites in CI against a disposable stack |
| Staging | None | A staging environment with smoke tests after every deploy |
| Seed profiles | Local seeders only | `staging` and `loadtest` seed profiles (`09 §6`) |
| Feature flags | CLAUDE.md says every phase's UI sits behind a flag; no code reads `feature_flags` | Wire up flags, or record a decision not to use them for the MVP |

## 5. Monitoring and operations

- **Error tracking:**
  - none in any service
  - add it to core-api, the AI service and the three apps, with personal data scrubbed
- **Metrics and alerts:**
  - API error rate and latency
  - queue depth and stuck jobs
  - evaluation failures and refunds
  - AI cost per interview against budget
  - SMS delivery failures
  - payment reconciliation
  - disk and database health
- **Uptime checks:**
  - `/up` on core-api
  - the AI service
  - each app
- **Logs:** central logging with a retention period, and no codes, tokens or transcripts in logs.
- **Runbooks:**
  - AI provider outage (what students see, and when to retry)
  - SMS outage
  - payment dispute
  - data access and deletion requests
  - suspending a consultancy
  - restoring from backup
  - rotating a leaked secret
- **Support:** a contact route for students and consultancies, and who answers it. **Decision.**

## 6. Planned but not built

These features are known and deliberately left for later, so they don't block a first launch:

- bulk SMS or CSV invites, and self-serve consultancy applications (`15 §6.6`)
- Khalti
- the real-interview debrief (M-8, Phase 5)
- the mobile app
- the commission and payout model

## 7. Suggested order

1. **Decisions (product owner):**
   - SMS provider
   - email provider
   - hosting provider and region
   - legal review and the texts
   - account-recovery approach
   - calibration pass mark
   - the remaining universities
   - support contact
2. **Infrastructure and secrets:** a staging environment first, then production with the same definition.
3. **Engineering blockers:**
   - SMS sender
   - legal pages and consent versions
   - account recovery
   - email
   - Turnstile and Google configuration
   - error tracking and alerts
4. **Evidence:**
   - real end-to-end AI run
   - transcription accuracy test
   - full calibration with counsellor scores
   - content verification and pattern approvals
5. **Gates:** load tests, ZAP and dependency scans, accessibility checks, and the external penetration test.
6. **Money:**
   - eSewa live merchant
   - non-refundable wording on the payment page and in the Terms
   - a real low-value payment test
7. **Soft launch** with a small group of students from one consultancy, with daily review of the evaluation review queue.
