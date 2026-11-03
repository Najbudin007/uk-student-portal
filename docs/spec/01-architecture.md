# 01 — Architecture, Scalability and Conventions

Target: **tens of thousands of concurrent users** (design point: 50,000 concurrent sessions, 5,000 sustained requests/second at the edge, peaks of 10,000 rps on search during intake seasons), with AI workloads isolated so they cannot degrade search, auth or bookings.

---

## 1. System context

```
                 ┌──────────── CDN / WAF (Cloudflare or CloudFront + AWS WAF) ────────────┐
                 │                                                                         │
   Browsers ───► │  apps/web (Next.js)   apps/admin (Next.js)   apps/partner (Next.js)     │
   Mobile (later)│        │ SSR/ISR + client fetch                                         │
                 └────────┼────────────────────────────────────────────────────────────────┘
                          ▼
                 ┌──────────────────────┐        internal HTTP (mTLS / signed JWT)
                 │  core-api (Laravel)  │ ◄────────────────────────────────┐
                 │  Octane + Swoole     │                                  │
                 │  REST /api/v1        │ ── jobs ──► Redis queues ──► Horizon workers
                 └──────┬───────┬───────┘                                  │
                        │       │ enqueue AI jobs (Redis Streams / SQS)    │
                        │       ▼                                          │
                        │  ┌──────────────────────┐                        │
                        │  │  ai-service (FastAPI)│── LLM / STT / TTS providers
                        │  │  uvicorn + workers   │                        │
                        │  └──────┬───────────────┘                        │
                        ▼         ▼                                        │
              ┌──────────────────────────────┐   ┌─────────┐   ┌─────────────────┐
              │ PostgreSQL 16 + pgvector     │   │ Redis 7 │   │ Object storage  │
              │ primary + 2 read replicas    │   │ cluster │   │ (S3 / R2)       │
              │ PgBouncer (transaction mode) │   └─────────┘   └─────────────────┘
              └──────────────────────────────┘
```

### Responsibilities

| Component | Owns | Never does |
|---|---|---|
| `apps/web` | Student UI, SEO pages (university/course detail via ISR), auth session cookie handling via BFF route handlers | Business rules, direct DB access |
| `apps/admin` | Admin UI | Same as above. Deployed on separate subdomain with IP allow-list option |
| `core-api` | Auth, RBAC, all business data, search, shortlist, bookings, payments, consultancy approval, recommendation filtering, audit logs | LLM calls (delegates to ai-service) |
| `ai-service` | LLM orchestration, embeddings, interview sessions, speech, evaluation, RAG, matching explanations | Writing to business tables; deciding which consultancies are eligible |
| PostgreSQL | System of record | — |
| Redis | Cache, sessions, rate limits, queues, locks, feature flags, leaderboards | Being the only copy of anything important |
| Object storage | Audio recordings, uploads, import files, exports | Public access without signed URLs (except public assets bucket) |

## 2. Scalability design

### 2.1 Stateless horizontal scaling
- All app tiers stateless. Sessions in Redis (web) or as short-lived JWT access tokens (15 min) + rotating refresh tokens (30 days) stored hashed in DB.
- Laravel runs on **Octane (Swoole)**; each pod ~ 200–400 rps for cached reads. Autoscale on CPU 60% and p95 latency.
- Next.js on Node 22, autoscaled; university/course detail pages use **ISR** (revalidate 3600s + on-demand revalidation webhook from core-api when an admin publishes changes).
- AI service autoscaled independently on queue depth (KEDA) and concurrent session count.

### 2.2 Database
- **PgBouncer** in transaction mode in front of Postgres; app pools sized so total server connections ≤ 400.
- **Read replicas** for search, detail and listing endpoints (Laravel `read`/`write` connections, `sticky = true`).
- Indexes defined in `02`. All list endpoints are keyset- or offset-paginated with max page size 50; offsets > 1,000 are rejected (use cursor).
- Search uses Postgres FTS (`tsvector` generated columns + GIN) and a **denormalised `course_search_index` table** (see `02 §4.9`) refreshed on publish, so the hot path is a single-table query with btree/GIN indexes. If p95 > 300 ms at target load, swap to OpenSearch/Meilisearch behind the same `SearchService` interface (design for that from day one: `App\Search\Contracts\CourseSearch`).
- Partition high-volume append tables by month: `audit_logs`, `recommendation_logs`, `ai_usage_logs`, `search_logs`, `interview_turns`.

### 2.3 Caching (Redis)
| Key pattern | TTL | Invalidation |
|---|---|---|
| `search:v{ver}:{hash(filters)}:{page}` | 300 s | bump `search:ver` on any publish |
| `facets:v{ver}:{hash(filters)}` | 300 s | same |
| `uni:{slug}:v{ver}` | 3600 s | publish event |
| `course:{public_id}:v{ver}` | 3600 s | publish event |
| `ref:countries`, `ref:subjects`, `ref:regions`, `ref:cities` | 24 h | admin change |
| `flags:*` | 60 s | admin change |
| `user:{id}:perms` | 600 s | role change |

Use cache stampede protection (`Cache::lock` / early recompute). Anonymous search responses also get `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` at the CDN.

### 2.4 Queues
- Laravel Horizon on Redis with named queues: `default`, `mail`, `imports`, `search-index`, `notifications`, `webhooks`, `ai-dispatch`.
- AI jobs go to `ai-dispatch`, which pushes to the AI service's own queue (Redis Streams or SQS). Results return via signed callback to `POST /internal/v1/ai/callbacks/{job_id}` or are polled by the client through core-api.
- All jobs idempotent (idempotency key per job); retries with exponential backoff; dead-letter queue with alert.

### 2.5 Real-time
- Interview and speaking sessions use **WebSocket** (or WebRTC for audio) terminated at the AI service through the gateway, authenticated by a short-lived session token minted by core-api (`POST /api/v1/interviews/{id}/session-token`, 5-minute TTL, single interview).
- Notifications use Laravel Reverb or Pusher-compatible service (Phase 4).

### 2.6 Rate limiting
| Scope | Limit |
|---|---|
| Anonymous search | 60 req/min/IP |
| Authenticated read | 300 req/min/user |
| OTP request | 5 sends/phone/hour, 10/phone/day, 10/IP/hour, CAPTCHA after 3 per IP in 10 min |
| OTP verify | 5 attempts/challenge, 10 wrong/phone/hour |
| Google OAuth + signup complete | 20/min/IP |
| AI-consuming endpoints | per-plan quotas (`plans.ai_quota`) + 10 req/min/user burst |
| Admin write | 120 req/min/user |

Return `429` with `Retry-After`.

### 2.7 Resilience
- Circuit breakers around LLM/STT/TTS providers; fallback model configured per task in `ai_model_configs`.
- AI service outage MUST NOT break directory, search, shortlist or bookings. UI shows "AI features temporarily unavailable".
- Health endpoints: `/health/live`, `/health/ready` (checks DB, Redis) on every service.

## 3. API conventions

- Base: `https://api.{domain}/api/v1`. Internal: `/internal/v1` (not exposed through public gateway).
- Auth: `Authorization: Bearer <access_token>` (Sanctum personal access tokens or JWT). Web app uses httpOnly secure cookies via Next.js BFF.
- Content: `application/json; charset=utf-8`.
- Success envelope:
  ```json
  { "data": { ... } | [ ... ], "meta": { "page": 1, "per_page": 20, "total": 532, "next_cursor": null } }
  ```
- Error envelope (RFC 9457 problem details compatible):
  ```json
  { "error": { "code": "validation_failed", "message": "The given data was invalid.", "details": { "phone": ["This phone number is not a valid mobile number."] }, "trace_id": "01J..." } }
  ```
- Standard codes: `400 bad_request`, `401 unauthenticated`, `403 forbidden`, `404 not_found`, `409 conflict`, `422 validation_failed`, `429 rate_limited`, `500 server_error`, `503 service_unavailable`.
- Pagination: `?page=&per_page=` (≤50) or `?cursor=`.
- Filtering: `?filter[field]=value`, ranges `?filter[tuition_max]=1800000` (minor units), multi `?filter[intake_month]=1,9`.
- Sorting: `?sort=tuition_asc|tuition_desc|name_asc|relevance|deadline_asc`.
- Idempotency: `Idempotency-Key` header required on POSTs that create payments or bookings.
- Every response has `X-Request-Id`; propagated to AI service and logs (W3C `traceparent`).

## 4. Laravel structure

```
app/
  Domain/
    Auth/  Countries/  Universities/  Courses/  Accommodation/  Search/
    Shortlists/  Students/  Matching/  Consultancies/  Counsellors/
    Bookings/  Payments/  Exams/  Interviews/  Recommendations/  Audit/
  Http/Controllers/Api/V1/...
  Http/Requests/...         (FormRequest validation per endpoint)
  Http/Resources/...        (API Resources = response shape)
  Policies/...              (one policy per model)
  Jobs/  Events/  Listeners/
```
- Use Actions (single-purpose classes) for writes, Query objects for complex reads.
- Every model has a Policy; controllers call `$this->authorize()`.
- Use `spatie/laravel-permission` for roles/permissions, `spatie/laravel-activitylog` or custom `audit_logs` for audit trail.

## 5. AI service structure

```
services/ai/
  app/main.py
  app/api/v1/  (internal endpoints only, called by core-api)
  app/engines/
    matching/      explanations for pre-filtered candidates
    interview/     session state machine, question generation, follow-ups, evaluation
    ielts/         speaking, writing evaluators; reading/listening auto-scoring
    pte/           task evaluators
    guidance/      study plans
  app/guardrails/  outcome-guarantee filter, entity validator, PII scrubber
  app/rag/         embeddings, retrieval over pgvector
  app/providers/   llm.py, stt.py, tts.py (pluggable, configured from ai_model_configs)
```
- Use the latest Claude models via the Anthropic API as the default LLM provider; keep provider pluggable.
- All prompts versioned in `ai_prompts` table (admin-editable, Phase 3+) with a file-based default.
- Every LLM call logs to `ai_usage_logs` (tokens, cost, latency, model, feature, user_id).

## 6. Frontend (apps/web)

- Next.js App Router, TypeScript strict, Tailwind + shadcn/ui, TanStack Query for client data, React Hook Form + Zod.
- Public routes (SSR/ISR, SEO): `/`, `/universities`, `/universities/[slug]`, `/universities/[slug]/courses/[courseSlug]`, `/courses` (search), `/compare`.
- Authenticated routes: `/dashboard`, `/shortlist`, `/profile`, later `/prep/*`, `/interviews/*`, `/counsellors/*`, `/bookings/*`.
- Search state lives in the URL query string (shareable, back-button safe).
- i18n-ready (`next-intl`), English only in Phase 1.
- Performance budget: LCP < 2.5 s on 4G mid-tier device, JS < 200 KB gz per route, CLS < 0.1.

## 7. Infrastructure

- Containers everywhere; Kubernetes (EKS/GKE) or ECS Fargate. Terraform for infra.
- Environments: `local` (Docker Compose), `staging`, `loadtest` (prod-sized, ephemeral), `production`.
- Region: `eu-west-2` (London) primary for UK data proximity and UK GDPR. Backups cross-region.
- Postgres: managed (RDS/Aurora PostgreSQL 16 or Cloud SQL) with PITR, daily snapshots retained 30 days.
- Secrets in AWS Secrets Manager / GCP Secret Manager. Never in env files committed to git.
- CI/CD: GitHub Actions — lint, typecheck, unit, integration (Postgres + Redis services), build images, deploy to staging, run smoke, manual approval to production, run smoke again.

## 8. Observability

- OpenTelemetry traces across web → core-api → ai-service.
- Logs: JSON, shipped to a central store; PII redacted.
- Metrics: RED per endpoint, queue depth, DB pool usage, cache hit ratio, AI cost per feature per day.
- Alerts: p95 > SLO for 5 min, error rate > 1%, queue depth growing for 10 min, AI daily cost > budget, DB CPU > 75%.

## 9. Non-functional requirements (SLOs)

| Endpoint class | p95 | p99 | Availability |
|---|---|---|---|
| Search (cached) | 150 ms | 400 ms | 99.9% |
| Search (uncached) | 400 ms | 900 ms | 99.9% |
| Detail pages (API) | 120 ms | 300 ms | 99.9% |
| Auth | 300 ms | 700 ms | 99.95% |
| Shortlist writes | 200 ms | 500 ms | 99.9% |
| AI text evaluation (async) | 20 s end-to-end | 45 s | 99.5% |
| AI interview turn (streaming first token) | 1.5 s | 3 s | 99.5% |

RPO 5 min, RTO 1 h.

## 10. Mobile (later)

- React Native + Expo, consuming the same `/api/v1` with token auth.
- Shares Zod schemas and the generated API client from `packages/`.
- Nothing in the API may assume a browser (no cookie-only endpoints without a token alternative).
