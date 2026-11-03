# 02 — Data Model (PostgreSQL 16 + pgvector)

All modules' tables are defined here so the schema supports every module from the start. Migrations for Phase 1 tables MUST land in Phase 1. Later-phase tables MAY land when their phase starts, but **enums, `countries`, `destination_settings`, RBAC tables and `feature_flags` land in Phase 1**.

Conventions (apply to every table unless stated):
- `id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
- `public_id CHAR(26) UNIQUE NOT NULL` (ULID) on any entity exposed in URLs/API
- `created_at`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `deleted_at TIMESTAMPTZ NULL` on business entities (soft delete)
- `created_by`, `updated_by BIGINT NULL REFERENCES users(id)` on admin-managed entities
- **Provenance block** (written `+PROVENANCE` below) on every fact table:
  ```sql
  source_url      TEXT NOT NULL,
  source_type     source_type NOT NULL DEFAULT 'official_website',
  academic_year   VARCHAR(9) NOT NULL,          -- e.g. '2027/28'
  effective_from  DATE NULL,
  effective_to    DATE NULL,
  verified_at     TIMESTAMPTZ NULL,
  verified_by     BIGINT NULL REFERENCES users(id),
  verification_status verification_status NOT NULL DEFAULT 'unverified'
  ```
- **Money** = `amount_minor BIGINT NOT NULL, currency CHAR(3) NOT NULL REFERENCES currencies(code)`.

---

## 1. Enums

```sql
CREATE TYPE country_status        AS ENUM ('active','inactive','coming_soon');
CREATE TYPE record_status         AS ENUM ('draft','in_review','published','archived');
CREATE TYPE verification_status   AS ENUM ('unverified','verified','stale','disputed');
CREATE TYPE source_type           AS ENUM ('official_website','official_prospectus','university_email','third_party','admin_estimate');
CREATE TYPE university_type       AS ENUM ('public','private','college','other');
CREATE TYPE degree_level          AS ENUM ('foundation','undergraduate','integrated_masters','postgraduate_taught','postgraduate_research','pre_masters','diploma','other');
CREATE TYPE study_mode            AS ENUM ('full_time','part_time','distance','blended');
CREATE TYPE fee_type              AS ENUM ('tuition_international','tuition_home','deposit','application','bench','lab','placement','other');
CREATE TYPE fee_period            AS ENUM ('per_year','total','per_module','one_off','per_semester');
CREATE TYPE requirement_kind      AS ENUM ('english_test','academic','work_experience','portfolio','interview','other');
CREATE TYPE english_test          AS ENUM ('ielts_academic','ielts_ukvi','pte_academic','toefl_ibt','duolingo','cambridge','other');
CREATE TYPE accommodation_type    AS ENUM ('university_halls','private_halls','shared_house','homestay','studio','other');
CREATE TYPE user_type             AS ENUM ('student','staff','counsellor','consultancy_user');
CREATE TYPE user_status           AS ENUM ('pending','active','suspended','deleted');
CREATE TYPE consultancy_status    AS ENUM ('pending','approved','suspended','deactivated','rejected');
CREATE TYPE booking_status        AS ENUM ('pending_payment','confirmed','rescheduled','cancelled_by_student','cancelled_by_provider','completed','no_show','disputed','refunded');
CREATE TYPE payment_status        AS ENUM ('requires_action','processing','succeeded','failed','refunded','partially_refunded');
CREATE TYPE exam_family           AS ENUM ('ielts','pte');
CREATE TYPE skill                 AS ENUM ('speaking','writing','reading','listening');
CREATE TYPE attempt_status        AS ENUM ('in_progress','submitted','evaluating','evaluated','failed','abandoned');
CREATE TYPE interview_status      AS ENUM ('scheduled','in_progress','completed','evaluating','evaluated','abandoned','failed');
CREATE TYPE fact_basis            AS ENUM ('verified','estimate','ai_inferred');
```

## 2. Reference and destination tables (Phase 1)

```sql
CREATE TABLE currencies (
  code CHAR(3) PRIMARY KEY,            -- 'GBP','AUD','CAD','NZD','USD','NPR','INR'
  name VARCHAR(64) NOT NULL,
  minor_unit SMALLINT NOT NULL DEFAULT 2,
  symbol VARCHAR(8) NOT NULL
);

CREATE TABLE countries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  iso2 CHAR(2) UNIQUE NOT NULL,        -- 'GB'
  iso3 CHAR(3) UNIQUE NOT NULL,        -- 'GBR'
  name VARCHAR(128) NOT NULL,
  slug VARCHAR(128) UNIQUE NOT NULL,   -- 'united-kingdom'
  default_currency CHAR(3) NOT NULL REFERENCES currencies(code),
  is_destination BOOLEAN NOT NULL DEFAULT false,  -- can students study here
  is_source BOOLEAN NOT NULL DEFAULT true,        -- can students come from here
  status country_status NOT NULL DEFAULT 'inactive',
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Seed: GB active destination; AU, CA, NZ inactive destinations; source countries (NP, IN, BD, PK, NG, LK, etc.) is_source=true.

CREATE TABLE destination_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  country_id BIGINT UNIQUE NOT NULL REFERENCES countries(id),
  staleness_days INT NOT NULL DEFAULT 180,
  academic_year_start_month SMALLINT NOT NULL DEFAULT 9,
  intake_months SMALLINT[] NOT NULL DEFAULT '{1,5,9}',
  supported_english_tests english_test[] NOT NULL,
  living_cost_guidance JSONB NOT NULL DEFAULT '{}',  -- e.g. {"london": {"amount_minor":..., "period":"per_month", "source_url":..., "verified_at":...}}
  visa_guidance_url TEXT NULL,
  features JSONB NOT NULL DEFAULT '{}',              -- {"pre_cas_interview":true,"ukvi_interview":true}
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE regions (            -- UK: England, Scotland, Wales, Northern Ireland; then sub-regions
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  country_id BIGINT NOT NULL REFERENCES countries(id),
  parent_id BIGINT NULL REFERENCES regions(id),
  name VARCHAR(128) NOT NULL, slug VARCHAR(128) NOT NULL,
  level SMALLINT NOT NULL,          -- 1=nation/state, 2=region
  UNIQUE (country_id, slug)
);

CREATE TABLE cities (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  country_id BIGINT NOT NULL REFERENCES countries(id),
  region_id BIGINT NULL REFERENCES regions(id),
  name VARCHAR(128) NOT NULL, slug VARCHAR(128) NOT NULL,
  latitude NUMERIC(9,6), longitude NUMERIC(9,6),
  UNIQUE (country_id, slug)
);

CREATE TABLE subjects (            -- hierarchical taxonomy, e.g. Computing > Data Science
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id BIGINT NULL REFERENCES subjects(id),
  name VARCHAR(160) NOT NULL, slug VARCHAR(160) UNIQUE NOT NULL,
  cah_code VARCHAR(16) NULL          -- UK HECoS/CAH mapping where available
);

CREATE TABLE qualifications (       -- source-country qualifications for academic requirements
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  country_id BIGINT NULL REFERENCES countries(id),   -- NULL = international (IB)
  name VARCHAR(160) NOT NULL,       -- 'Bachelor degree (4 years)', 'NEB +2', 'A-Levels'
  level degree_level NOT NULL,
  grading_scheme JSONB NOT NULL      -- {"type":"percentage"} | {"type":"gpa","max":4.0} | {"type":"uk_class"}
);

CREATE TABLE feature_flags (
  key VARCHAR(100) PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT false,
  rules JSONB NOT NULL DEFAULT '{}', updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## 3. Identity and access (Phase 1)

```sql
CREATE TABLE users (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id CHAR(26) UNIQUE NOT NULL,
  type user_type NOT NULL,
  phone_e164 VARCHAR(16) NULL,            -- students sign in by phone OTP; E.164, e.g. '+9779812345678'
  phone_verified_at TIMESTAMPTZ NULL,
  email CITEXT NULL,                       -- optional for students (Google or added later); required for staff
  email_verified_at TIMESTAMPTZ NULL,
  password_hash TEXT NULL,                 -- staff only; always NULL for students (no student passwords)
  first_name VARCHAR(100) NOT NULL, last_name VARCHAR(100) NOT NULL,
  country_id BIGINT NULL REFERENCES countries(id),   -- residence
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  locale VARCHAR(10) NOT NULL DEFAULT 'en',
  status user_status NOT NULL DEFAULT 'pending',
  mfa_secret_encrypted TEXT NULL, mfa_enabled_at TIMESTAMPTZ NULL,
  last_login_at TIMESTAMPTZ NULL,
  marketing_opt_in BOOLEAN NOT NULL DEFAULT false,
  terms_accepted_at TIMESTAMPTZ NOT NULL,
  privacy_version VARCHAR(16) NOT NULL,
  created_at, updated_at, deleted_at,
  CHECK (phone_e164 IS NOT NULL OR email IS NOT NULL),
  CHECK (type <> 'student' OR password_hash IS NULL)
);
CREATE UNIQUE INDEX users_phone_uniq ON users (phone_e164) WHERE phone_e164 IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX users_email_uniq ON users (email)      WHERE email IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE otp_challenges (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id CHAR(26) UNIQUE NOT NULL,
  phone_e164 VARCHAR(16) NOT NULL,
  purpose VARCHAR(16) NOT NULL CHECK (purpose IN ('login','link_phone','change_phone','reauth')),
  user_id BIGINT NULL REFERENCES users(id),     -- set for link/change/reauth
  code_hmac CHAR(64) NOT NULL,                  -- HMAC-SHA256(code, OTP_PEPPER); never plaintext
  channel VARCHAR(16) NOT NULL,                 -- 'sms','whatsapp'
  provider VARCHAR(32) NOT NULL, provider_ref VARCHAR(191) NULL, delivery_status VARCHAR(16) NULL,
  attempts SMALLINT NOT NULL DEFAULT 0, send_count SMALLINT NOT NULL DEFAULT 1,
  ip INET NULL, expires_at TIMESTAMPTZ NOT NULL, consumed_at TIMESTAMPTZ NULL, locked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON otp_challenges (phone_e164, created_at DESC);
-- Hot counters (sends per phone/IP, wrong attempts) live in Redis; this table is the audit trail. Purge rows after 90 days.

CREATE TABLE signup_tokens (token_hash CHAR(64) PRIMARY KEY, phone_e164 VARCHAR(16) NULL, google_sub VARCHAR(191) NULL, prefill JSONB, expires_at TIMESTAMPTZ NOT NULL, consumed_at TIMESTAMPTZ NULL);

CREATE TABLE social_accounts (user_id FK, provider VARCHAR(32), provider_user_id VARCHAR(191), email CITEXT NULL, linked_at TIMESTAMPTZ, UNIQUE(provider, provider_user_id));  -- provider 'google' (Phase 1), 'apple' (mobile)
CREATE TABLE refresh_tokens (id, user_id FK, token_hash CHAR(64) UNIQUE, device_name VARCHAR(100), ip INET, user_agent TEXT, expires_at, revoked_at, created_at);
CREATE TABLE password_reset_tokens (email CITEXT PRIMARY KEY, token_hash CHAR(64), created_at);  -- staff only
CREATE TABLE login_attempts (id, method VARCHAR(16), identifier_hash CHAR(64), ip INET, succeeded BOOLEAN, created_at);  -- method: otp/google/password; partitioned monthly

-- spatie/laravel-permission tables: roles, permissions, model_has_roles, model_has_permissions, role_has_permissions
-- plus a scope column for consultancy-scoped roles:
ALTER TABLE model_has_roles ADD COLUMN consultancy_id BIGINT NULL;  -- scoped role membership (Phase 4+)

CREATE TABLE consents (
  id, user_id FK, type VARCHAR(64) NOT NULL,     -- 'terms','privacy','marketing','share_profile_with_consultancy'
  version VARCHAR(16) NOT NULL, granted BOOLEAN NOT NULL,
  subject_type VARCHAR(64) NULL, subject_id BIGINT NULL,   -- e.g. consultancy
  ip INET, created_at
);

CREATE TABLE audit_logs (   -- partitioned by month on created_at
  id BIGINT, actor_id BIGINT NULL, actor_type VARCHAR(32), action VARCHAR(100) NOT NULL,
  subject_type VARCHAR(100), subject_id BIGINT, before JSONB, after JSONB,
  ip INET, user_agent TEXT, request_id VARCHAR(64), created_at TIMESTAMPTZ NOT NULL
);
```

## 4. University directory (Phase 1)

```sql
CREATE TABLE universities (
  id, public_id,
  country_id BIGINT NOT NULL REFERENCES countries(id),
  name VARCHAR(255) NOT NULL, short_name VARCHAR(64) NULL,
  slug VARCHAR(191) NOT NULL,
  type university_type NOT NULL,
  ukprn VARCHAR(16) NULL,                 -- UK provider ref number; generic: external_ref
  external_refs JSONB NOT NULL DEFAULT '{}',
  overview TEXT NULL, founded_year SMALLINT NULL,
  logo_path TEXT NULL, hero_image_path TEXT NULL,
  website_url TEXT NOT NULL, international_page_url TEXT NULL,
  main_city_id BIGINT NULL REFERENCES cities(id),
  student_population INT NULL, international_student_pct NUMERIC(5,2) NULL,
  has_accommodation BOOLEAN NOT NULL DEFAULT false,      -- denormalised from accommodation_options
  status record_status NOT NULL DEFAULT 'draft',
  published_at TIMESTAMPTZ NULL,
  verified_at TIMESTAMPTZ NULL,           -- overall profile verification
  search_vector TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', coalesce(name,'')||' '||coalesce(short_name,'')||' '||coalesce(overview,''))) STORED,
  created_at, updated_at, deleted_at, created_by, updated_by,
  UNIQUE (country_id, slug)
);
CREATE INDEX ON universities USING GIN (search_vector);
CREATE INDEX ON universities (country_id, status) WHERE deleted_at IS NULL;

CREATE TABLE university_campuses (
  id, public_id, university_id FK NOT NULL,
  name VARCHAR(191) NOT NULL, city_id FK NOT NULL, region_id FK NULL,
  address TEXT NULL, postcode VARCHAR(16) NULL,
  latitude NUMERIC(9,6), longitude NUMERIC(9,6),
  is_main BOOLEAN NOT NULL DEFAULT false,
  created_at, updated_at, deleted_at
);

CREATE TABLE university_rankings (   -- only with source
  id, university_id FK, publisher VARCHAR(64) NOT NULL,   -- 'QS','THE','CUG','Guardian'
  year SMALLINT NOT NULL, rank_value INT NULL, rank_band VARCHAR(32) NULL,
  subject_id FK NULL,                 -- NULL = overall
  source_url TEXT NOT NULL, verified_at TIMESTAMPTZ NULL,
  UNIQUE (university_id, publisher, year, subject_id)
);

CREATE TABLE university_sources (    -- every source document/page used for this university
  id, university_id FK, url TEXT NOT NULL, title VARCHAR(255),
  source_type source_type NOT NULL, captured_at TIMESTAMPTZ NOT NULL,
  snapshot_path TEXT NULL,             -- object storage copy (HTML/PDF) for evidence
  content_hash CHAR(64) NULL,          -- detect page changes in re-verification jobs
  notes TEXT NULL, created_by, created_at
);

CREATE TABLE university_general_requirements (   -- general guidance only, never used for eligibility if course row exists
  id, university_id FK, kind requirement_kind NOT NULL, english_test english_test NULL,
  min_overall NUMERIC(4,1) NULL, min_components JSONB NULL,
  description TEXT NOT NULL,
  +PROVENANCE, created_at, updated_at, deleted_at
);
```

### 4.1 Courses

```sql
CREATE TABLE courses (
  id, public_id,
  university_id BIGINT NOT NULL REFERENCES universities(id),
  campus_id BIGINT NULL REFERENCES university_campuses(id),
  country_id BIGINT NOT NULL REFERENCES countries(id),     -- denormalised for filtering
  title VARCHAR(255) NOT NULL,         -- 'Data Science'
  award VARCHAR(32) NOT NULL,          -- 'MSc','BSc (Hons)','MBA','PhD'
  slug VARCHAR(191) NOT NULL,
  degree_level degree_level NOT NULL,
  study_mode study_mode NOT NULL,
  duration_months SMALLINT NOT NULL,
  has_placement BOOLEAN NOT NULL DEFAULT false,
  placement_duration_months SMALLINT NULL,
  summary TEXT NULL, description TEXT NULL,
  modules JSONB NOT NULL DEFAULT '[]',          -- [{"name":..., "credits":..., "core":true}]
  career_outcomes TEXT NULL,
  course_url TEXT NOT NULL,
  ucas_code VARCHAR(16) NULL,
  status record_status NOT NULL DEFAULT 'draft',
  published_at TIMESTAMPTZ NULL,
  search_vector TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title,'')),'A') ||
    setweight(to_tsvector('english', coalesce(award,'')),'B') ||
    setweight(to_tsvector('english', coalesce(summary,'')),'C')) STORED,
  embedding VECTOR(1024) NULL,          -- for semantic search/matching (Phase 2)
  created_at, updated_at, deleted_at, created_by, updated_by,
  UNIQUE (university_id, slug)
);
CREATE INDEX ON courses USING GIN (search_vector);
CREATE INDEX ON courses USING hnsw (embedding vector_cosine_ops);

CREATE TABLE course_subjects (course_id FK, subject_id FK, is_primary BOOLEAN DEFAULT false, PRIMARY KEY (course_id, subject_id));

CREATE TABLE course_intakes (
  id, public_id, course_id FK NOT NULL,
  intake_month SMALLINT NOT NULL CHECK (intake_month BETWEEN 1 AND 12),
  intake_year SMALLINT NOT NULL,
  start_date DATE NULL,
  application_open_date DATE NULL,
  application_deadline DATE NULL,            -- international deadline
  deposit_deadline DATE NULL,
  cas_deadline DATE NULL,                    -- UK-specific field, nullable; country-agnostic name in 'deadlines' JSON for others
  extra_deadlines JSONB NOT NULL DEFAULT '[]',
  is_open BOOLEAN NOT NULL DEFAULT true,
  +PROVENANCE, created_at, updated_at, deleted_at,
  UNIQUE (course_id, intake_year, intake_month)
);

CREATE TABLE course_fees (
  id, course_id FK NOT NULL,
  course_intake_id FK NULL,                  -- NULL = applies to all intakes in academic_year
  fee_type fee_type NOT NULL,
  period fee_period NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  currency CHAR(3) NOT NULL REFERENCES currencies(code),
  notes TEXT NULL,
  +PROVENANCE, created_at, updated_at, deleted_at
);
CREATE INDEX ON course_fees (course_id, fee_type, academic_year) WHERE deleted_at IS NULL;

CREATE TABLE course_requirements (
  id, course_id FK NOT NULL,
  course_intake_id FK NULL,
  kind requirement_kind NOT NULL,
  -- english_test kind:
  english_test english_test NULL,
  min_overall NUMERIC(4,1) NULL,             -- IELTS 6.5, PTE 58
  min_components JSONB NULL,                 -- {"speaking":6.0,"writing":6.0,"reading":5.5,"listening":5.5}
  -- academic kind:
  qualification_id FK NULL,
  min_grade_text VARCHAR(191) NULL,          -- 'UK 2:1 or equivalent'
  min_grade_normalised NUMERIC(5,2) NULL,    -- 0–100 scale for matching
  source_country_id FK NULL,                 -- country-specific equivalency (e.g. Nepal 65%)
  -- other:
  description TEXT NOT NULL,
  is_mandatory BOOLEAN NOT NULL DEFAULT true,
  +PROVENANCE, created_at, updated_at, deleted_at,
  CHECK (kind <> 'english_test' OR (english_test IS NOT NULL AND min_overall IS NOT NULL))
);
CREATE INDEX ON course_requirements (course_id, kind, english_test) WHERE deleted_at IS NULL;

CREATE TABLE scholarships (
  id, public_id, university_id FK NOT NULL,
  name VARCHAR(255) NOT NULL, description TEXT,
  amount_minor BIGINT NULL, currency CHAR(3) NULL,
  amount_pct NUMERIC(5,2) NULL, amount_text VARCHAR(191) NULL,
  eligibility TEXT NULL, is_automatic BOOLEAN DEFAULT false,
  applies_to_all_courses BOOLEAN NOT NULL DEFAULT false,
  degree_levels degree_level[] NULL,
  source_country_ids BIGINT[] NULL,           -- nationality restriction
  application_deadline DATE NULL, url TEXT NOT NULL,
  +PROVENANCE, created_at, updated_at, deleted_at
);
CREATE TABLE course_scholarships (course_id FK, scholarship_id FK, PRIMARY KEY (course_id, scholarship_id));
```

### 4.2 Accommodation

```sql
CREATE TABLE accommodation_options (
  id, public_id, university_id FK NOT NULL, campus_id FK NULL, city_id FK NOT NULL,
  name VARCHAR(255) NOT NULL, type accommodation_type NOT NULL,
  is_university_managed BOOLEAN NOT NULL,
  guaranteed_for_international_first_year BOOLEAN NULL,
  room_types JSONB NOT NULL DEFAULT '[]',     -- ["ensuite","standard","studio"]
  catered BOOLEAN NULL, bills_included BOOLEAN NULL,
  distance_to_campus_km NUMERIC(5,2) NULL,
  url TEXT NULL, description TEXT NULL,
  +PROVENANCE, created_at, updated_at, deleted_at
);
CREATE TABLE accommodation_costs (
  id, accommodation_option_id FK NOT NULL, room_type VARCHAR(64) NOT NULL,
  amount_minor BIGINT NOT NULL, currency CHAR(3) NOT NULL,
  period VARCHAR(16) NOT NULL CHECK (period IN ('per_week','per_month','per_year','per_contract')),
  contract_weeks SMALLINT NULL,
  +PROVENANCE, created_at, updated_at, deleted_at
);
```

### 4.3 Data operations

```sql
CREATE TABLE data_imports (
  id, public_id, type VARCHAR(32) NOT NULL,   -- 'universities','courses','fees','requirements','intakes','accommodation','scholarships'
  file_path TEXT NOT NULL, status VARCHAR(16) NOT NULL,  -- 'uploaded','validating','validated','failed','applying','applied','rolled_back'
  total_rows INT, valid_rows INT, error_rows INT, errors JSONB, summary JSONB,
  dry_run BOOLEAN NOT NULL DEFAULT true, created_by FK, applied_by FK NULL, applied_at TIMESTAMPTZ NULL,
  created_at, updated_at
);
CREATE TABLE data_change_requests (   -- review workflow for edits to published facts
  id, subject_type VARCHAR(64), subject_id BIGINT, proposed JSONB NOT NULL, reason TEXT,
  status VARCHAR(16) NOT NULL DEFAULT 'pending',   -- pending/approved/rejected
  requested_by FK, reviewed_by FK NULL, reviewed_at TIMESTAMPTZ NULL, created_at, updated_at
);
CREATE TABLE slug_history (           -- 301 redirects when a university/course slug changes
  id, subject_type VARCHAR(32) NOT NULL, subject_id BIGINT NOT NULL, old_slug VARCHAR(191) NOT NULL, created_at,
  UNIQUE (subject_type, old_slug)
);
CREATE TABLE data_reports (           -- students report wrong info
  id, user_id FK NULL, subject_type VARCHAR(64), subject_id BIGINT, field VARCHAR(64) NULL,
  message TEXT NOT NULL, status VARCHAR(16) NOT NULL DEFAULT 'open', resolved_by FK NULL, created_at, updated_at
);
```

### 4.4 Denormalised search index (`course_search_index`)

Single row per **published course × open intake** (or per course with `intake_id NULL` if no intakes). Rebuilt by `search-index` queue job on any publish of course, intake, fee, requirement, accommodation, scholarship, campus or university.

```sql
CREATE TABLE course_search_index (
  course_id BIGINT NOT NULL, course_intake_id BIGINT NULL,
  country_id BIGINT NOT NULL, university_id BIGINT NOT NULL,
  university_name VARCHAR(255), university_slug VARCHAR(191), university_type university_type,
  course_public_id CHAR(26), course_slug VARCHAR(191), course_title VARCHAR(255), award VARCHAR(32),
  degree_level degree_level, study_mode study_mode, duration_months SMALLINT,
  region_ids BIGINT[], city_ids BIGINT[], subject_ids BIGINT[],
  intake_month SMALLINT NULL, intake_year SMALLINT NULL, application_deadline DATE NULL,
  tuition_intl_per_year_minor BIGINT NULL, tuition_currency CHAR(3) NULL, tuition_academic_year VARCHAR(9) NULL,
  tuition_period_basis VARCHAR(24) NOT NULL DEFAULT 'per_year',
  ielts_overall NUMERIC(4,1) NULL, ielts_min_component NUMERIC(4,1) NULL, ielts_components JSONB NULL,
  pte_overall NUMERIC(4,1) NULL, pte_min_component NUMERIC(4,1) NULL,
  has_accommodation BOOLEAN, accommodation_types accommodation_type[], min_accommodation_weekly_minor BIGINT NULL,
  has_scholarship BOOLEAN, has_placement BOOLEAN,
  ranking_best INT NULL,
  min_grade_normalised NUMERIC(5,2) NULL,
  facts_verified BOOLEAN NOT NULL, oldest_verified_at TIMESTAMPTZ NULL,
  search_vector TSVECTOR,
  refreshed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY
);
CREATE UNIQUE INDEX csi_pk ON course_search_index (course_id, COALESCE(course_intake_id, 0));
CREATE INDEX csi_fts   ON course_search_index USING GIN (search_vector);
CREATE INDEX csi_main  ON course_search_index (country_id, degree_level, tuition_intl_per_year_minor);
CREATE INDEX csi_intk  ON course_search_index (country_id, intake_month, intake_year);
CREATE INDEX csi_ielts ON course_search_index (country_id, ielts_overall);
CREATE INDEX csi_pte   ON course_search_index (country_id, pte_overall);
CREATE INDEX csi_city  ON course_search_index USING GIN (city_ids);
CREATE INDEX csi_reg   ON course_search_index USING GIN (region_ids);
CREATE INDEX csi_subj  ON course_search_index USING GIN (subject_ids);
CREATE INDEX csi_uni   ON course_search_index (university_id);
```
Rules for index values:
- `tuition_intl_per_year_minor` = the `tuition_international` fee with `period='per_year'` for the latest academic year with `verification_status IN ('verified','stale')`. If only a `total` fee exists, store `total / ceil(duration_months/12)` and set `tuition_period_basis = 'derived_from_total'` (add this `VARCHAR(24)` column; default `'per_year'`) so the API can label it.
- `facts_verified` = true only when the tuition, English requirement and intake rows used for this index row all have `verification_status = 'verified'`.
- `ielts_overall` comes only from course-level `english_test='ielts_academic'` or `'ielts_ukvi'` requirements (lowest of the two if both). Never from `university_general_requirements`.

## 5. Students and shortlists (Phase 1)

```sql
CREATE TABLE student_profiles (
  id, user_id FK UNIQUE NOT NULL,
  date_of_birth DATE NULL, nationality_country_id FK NULL,
  highest_qualification_id FK NULL, highest_grade_text VARCHAR(64) NULL, highest_grade_normalised NUMERIC(5,2) NULL,
  graduation_year SMALLINT NULL, gap_years SMALLINT NULL,
  work_experience_months SMALLINT NULL,
  career_goals TEXT NULL,
  completeness_pct SMALLINT NOT NULL DEFAULT 0,
  created_at, updated_at
);

CREATE TABLE student_preferences (     -- Phase 1 partial (saved filter defaults), Phase 2 full
  id, user_id FK UNIQUE NOT NULL,
  destination_country_id FK NOT NULL,     -- GB in Phase 1
  preferred_subject_ids BIGINT[] NOT NULL DEFAULT '{}',
  preferred_degree_level degree_level NULL,
  preferred_region_ids BIGINT[] NOT NULL DEFAULT '{}',
  preferred_city_ids BIGINT[] NOT NULL DEFAULT '{}',
  tuition_budget_max_minor BIGINT NULL, budget_currency CHAR(3) NULL,
  living_budget_monthly_minor BIGINT NULL,
  target_intake_month SMALLINT NULL, target_intake_year SMALLINT NULL,
  study_mode study_mode NULL,
  needs_accommodation BOOLEAN NULL,
  created_at, updated_at
);

CREATE TABLE student_test_scores (
  id, user_id FK NOT NULL, test english_test NOT NULL,
  overall NUMERIC(4,1) NOT NULL, components JSONB NOT NULL,
  is_official BOOLEAN NOT NULL DEFAULT false,  -- self-reported official vs platform mock estimate
  test_date DATE NULL, source VARCHAR(16) NOT NULL DEFAULT 'self_reported', -- 'self_reported','platform_mock'
  created_at, updated_at
);

CREATE TABLE shortlists (
  id, public_id, user_id FK NOT NULL, name VARCHAR(100) NOT NULL DEFAULT 'My shortlist',
  is_default BOOLEAN NOT NULL DEFAULT false, created_at, updated_at, deleted_at
);
CREATE UNIQUE INDEX ON shortlists (user_id) WHERE is_default AND deleted_at IS NULL;

CREATE TABLE shortlist_items (
  id, shortlist_id FK NOT NULL, course_id FK NOT NULL, course_intake_id FK NULL,
  note VARCHAR(1000) NULL, priority SMALLINT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'considering',   -- considering/applying/applied/offer/rejected/withdrawn
  snapshot JSONB NOT NULL,      -- fees/requirements at time of saving, to show "changed since you saved"
  created_at, updated_at,
  UNIQUE (shortlist_id, course_id, course_intake_id)
);

CREATE TABLE saved_searches (
  id, public_id, user_id FK NOT NULL, name VARCHAR(100), query JSONB NOT NULL,
  notify_new_results BOOLEAN NOT NULL DEFAULT false, last_notified_at TIMESTAMPTZ NULL, created_at, updated_at
);

CREATE TABLE compare_sets (id, user_id FK NULL, session_key VARCHAR(64) NULL, course_ids BIGINT[] NOT NULL CHECK (cardinality(course_ids) <= 4), created_at, updated_at);

CREATE TABLE search_logs (   -- partitioned monthly; anonymised
  id, user_id BIGINT NULL, session_hash CHAR(64), query TEXT NULL, filters JSONB, result_count INT, latency_ms INT, created_at
);
```

## 6. Matching and recommendations (Phase 2)

```sql
CREATE TABLE recommendation_rules (
  id, public_id, scope VARCHAR(32) NOT NULL,      -- 'university_match','consultancy','prep_plan'
  country_id FK NULL, name VARCHAR(191), description TEXT,
  conditions JSONB NOT NULL,                      -- declarative DSL, see 06 §3
  weight NUMERIC(6,3) NOT NULL DEFAULT 1.0,
  is_active BOOLEAN NOT NULL DEFAULT true, version INT NOT NULL DEFAULT 1,
  created_by, updated_by, created_at, updated_at
);

CREATE TABLE university_matches (
  id, user_id FK NOT NULL, course_id FK NOT NULL, course_intake_id FK NULL,
  match_score NUMERIC(5,2) NOT NULL, band VARCHAR(16) NOT NULL,   -- 'strong','possible','reach'
  eligibility JSONB NOT NULL,       -- {"english":{"status":"gap","required":6.5,"current":6.0,"basis":"verified"}, ...}
  explanation TEXT NULL, explanation_basis fact_basis NOT NULL DEFAULT 'verified',
  generated_at TIMESTAMPTZ NOT NULL, recommendation_log_id FK, dismissed_at TIMESTAMPTZ NULL,
  UNIQUE (user_id, course_id, course_intake_id)
);

CREATE TABLE recommendation_logs (    -- partitioned monthly
  id, public_id, user_id FK, scope VARCHAR(32), input_snapshot JSONB NOT NULL,
  candidate_ids BIGINT[] NOT NULL, rule_ids BIGINT[] NOT NULL, scores JSONB NOT NULL,
  ai_model VARCHAR(64) NULL, prompt_version VARCHAR(32) NULL,
  ai_output_raw JSONB NULL, discarded_entities JSONB NOT NULL DEFAULT '[]',   -- hallucinated names that were dropped
  final_output JSONB NOT NULL, created_at
);

CREATE TABLE recommendation_feedback (
  id, recommendation_log_id FK, user_id FK, item_type VARCHAR(32), item_id BIGINT,
  rating SMALLINT CHECK (rating BETWEEN -1 AND 1), reason VARCHAR(64), comment TEXT, created_at
);
```

## 7. Consultancies and counsellors (Phase 2 catalogue, Phase 4 booking)

```sql
CREATE TABLE consultancies (
  id, public_id, name VARCHAR(255) NOT NULL, slug VARCHAR(191) UNIQUE NOT NULL,
  legal_name VARCHAR(255), registration_number VARCHAR(100), logo_path TEXT,
  description TEXT, website_url TEXT, email CITEXT, phone VARCHAR(32),
  head_office_country_id FK, head_office_city_id FK NULL,
  status consultancy_status NOT NULL DEFAULT 'pending',
  is_active BOOLEAN NOT NULL DEFAULT false,
  online_counselling_enabled BOOLEAN NOT NULL DEFAULT false,
  booking_enabled BOOLEAN NOT NULL DEFAULT false,
  recommendation_priority SMALLINT NOT NULL DEFAULT 5 CHECK (recommendation_priority BETWEEN 1 AND 10),
  recommendation_weight NUMERIC(5,2) NOT NULL DEFAULT 1.0,
  display_order INT NOT NULL DEFAULT 0,
  avg_rating NUMERIC(3,2) NULL, review_count INT NOT NULL DEFAULT 0,
  approved_at TIMESTAMPTZ NULL, approved_by FK NULL,
  created_at, updated_at, deleted_at, created_by, updated_by
);
CREATE INDEX consultancies_eligible ON consultancies (status, is_active) WHERE deleted_at IS NULL;

CREATE TABLE consultancy_approvals (id, consultancy_id FK, from_status consultancy_status, to_status consultancy_status, reason TEXT, documents JSONB, actor_id FK, created_at);
CREATE TABLE consultancy_destinations (consultancy_id FK, country_id FK, PRIMARY KEY (consultancy_id, country_id));
CREATE TABLE consultancy_offices (id, consultancy_id FK, country_id FK, city_id FK, address TEXT, phone VARCHAR(32), in_person_enabled BOOLEAN DEFAULT true);
CREATE TABLE consultancy_operating_regions (consultancy_id FK, country_id FK, region_id FK NULL, PRIMARY KEY(consultancy_id, country_id, region_id));  -- source-country regions they serve
CREATE TABLE consultancy_services (id, consultancy_id FK, service_code VARCHAR(48) NOT NULL, description TEXT);  -- 'admission','visa_guidance','ielts_counselling','scholarship','accommodation'
CREATE TABLE consultancy_specializations (consultancy_id FK, subject_id FK, PRIMARY KEY(consultancy_id, subject_id));
CREATE TABLE consultancy_student_categories (consultancy_id FK, degree_level degree_level, PRIMARY KEY(consultancy_id, degree_level));
CREATE TABLE consultancy_recommendation_rules (id, consultancy_id FK, rule_id FK NULL, conditions JSONB, weight_override NUMERIC(5,2) NULL, is_active BOOLEAN DEFAULT true, created_at, updated_at);
CREATE TABLE sponsored_placements (
  id, consultancy_id FK, placement VARCHAR(48) NOT NULL,   -- 'consultancy_list_top','course_detail_sidebar'
  country_id FK NULL, subject_ids BIGINT[] NULL,
  starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
  disclosure_text VARCHAR(100) NOT NULL DEFAULT 'Sponsored', is_active BOOLEAN DEFAULT true,
  contract_ref VARCHAR(100), created_by, created_at, updated_at
);
CREATE TABLE consultancy_leads (id, public_id, consultancy_id FK, user_id FK, source VARCHAR(32), recommendation_log_id FK NULL, consent_id FK NOT NULL, status VARCHAR(24) DEFAULT 'new', created_at, updated_at);
CREATE TABLE consultancy_members (consultancy_id FK, user_id FK, role VARCHAR(32), PRIMARY KEY (consultancy_id, user_id));  -- staff of consultancy; NOT students

CREATE TABLE counsellors (
  id, public_id, user_id FK UNIQUE NULL, consultancy_id FK NULL,   -- NULL = independent counsellor
  display_name VARCHAR(191), headline VARCHAR(255), bio TEXT, photo_path TEXT,
  years_experience SMALLINT, languages VARCHAR(8)[] NOT NULL DEFAULT '{en}',
  status consultancy_status NOT NULL DEFAULT 'pending', is_active BOOLEAN NOT NULL DEFAULT false,
  avg_rating NUMERIC(3,2), review_count INT DEFAULT 0, timezone VARCHAR(64) NOT NULL,
  created_at, updated_at, deleted_at
);
CREATE TABLE counsellor_specializations (counsellor_id FK, kind VARCHAR(32), ref_id BIGINT NULL, label VARCHAR(100));  -- kind: subject/destination/service/exam
CREATE TABLE counsellor_availability (id, counsellor_id FK, weekday SMALLINT, start_time TIME, end_time TIME, mode VARCHAR(16), effective_from DATE, effective_to DATE NULL);
CREATE TABLE counsellor_time_off (id, counsellor_id FK, starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ, reason VARCHAR(191));
```

## 8. Bookings and payments (Phase 4)

```sql
CREATE TABLE consultation_services (
  id, public_id, consultancy_id FK NULL, counsellor_id FK NULL,
  name VARCHAR(191), description TEXT, duration_minutes SMALLINT NOT NULL,
  mode VARCHAR(16) NOT NULL CHECK (mode IN ('online','in_person','both')),
  price_minor BIGINT NOT NULL, currency CHAR(3) NOT NULL,
  cancellation_policy JSONB NOT NULL,   -- {"free_until_hours":24,"refund_pct_after":50}
  is_active BOOLEAN DEFAULT true, created_at, updated_at, deleted_at
);
CREATE TABLE consultation_bookings (
  id, public_id, student_id FK NOT NULL, counsellor_id FK NOT NULL, consultancy_id FK NULL, service_id FK NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL, mode VARCHAR(16) NOT NULL,
  meeting_url TEXT NULL, location TEXT NULL,
  status booking_status NOT NULL, price_minor BIGINT, currency CHAR(3),
  student_notes TEXT, shared_profile_consent_id FK NULL,
  cancelled_at, cancelled_by FK NULL, cancellation_reason TEXT,
  reschedule_count SMALLINT NOT NULL DEFAULT 0, previous_booking_id FK NULL,
  created_at, updated_at,
  EXCLUDE USING gist (counsellor_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status IN ('pending_payment','confirmed','rescheduled'))
);
CREATE TABLE booking_slot_holds (id, counsellor_id FK, starts_at, ends_at, user_id FK, expires_at TIMESTAMPTZ NOT NULL);  -- 10-min hold during checkout (also mirrored in Redis)
CREATE TABLE booking_payments (id, booking_id FK, provider VARCHAR(32), provider_ref VARCHAR(191) UNIQUE, amount_minor, currency, status payment_status, raw JSONB, created_at, updated_at);
CREATE TABLE booking_refunds (id, booking_payment_id FK, amount_minor, reason, provider_ref, status, created_by, created_at);
CREATE TABLE booking_events (id, booking_id FK, type VARCHAR(48), payload JSONB, actor_id FK NULL, created_at);
CREATE TABLE booking_disputes (id, booking_id FK, raised_by FK, reason TEXT, status VARCHAR(16), resolution TEXT, resolved_by FK, created_at, updated_at);
CREATE TABLE reviews (id, booking_id FK UNIQUE, student_id FK, counsellor_id FK, consultancy_id FK NULL, rating SMALLINT CHECK (rating BETWEEN 1 AND 5), body TEXT, status VARCHAR(16) DEFAULT 'pending', created_at);
CREATE TABLE payment_webhook_events (id, provider, event_id VARCHAR(191) UNIQUE, type, payload JSONB, processed_at, created_at);
```

## 9. Exams: IELTS and PTE (Phase 3 / 4) — destination-agnostic

```sql
CREATE TABLE exam_formats (id, family exam_family, code VARCHAR(48) UNIQUE, name VARCHAR(191), version VARCHAR(16), structure JSONB NOT NULL, is_active BOOLEAN);
  -- e.g. 'ielts_academic_full', 'ielts_writing_section', 'pte_academic_full'
CREATE TABLE exam_task_types (id, family exam_family, code VARCHAR(48) UNIQUE, skill skill, name, instructions TEXT, timing JSONB, scoring_rubric_id FK);
  -- IELTS: writing_task_1_academic, writing_task_2, speaking_part_1..3, reading_*, listening_*
  -- PTE: read_aloud, repeat_sentence, describe_image, retell_lecture, answer_short_question, summarize_written_text, essay, ...
CREATE TABLE scoring_rubrics (id, family exam_family, code, version, criteria JSONB NOT NULL, band_mapping JSONB);
CREATE TABLE question_banks (id, family exam_family, name, status record_status);
CREATE TABLE questions (
  id, public_id, question_bank_id FK, task_type_id FK, difficulty SMALLINT,
  prompt JSONB NOT NULL, assets JSONB NOT NULL DEFAULT '[]',   -- audio/image object keys
  answer_key JSONB NULL, model_answer TEXT NULL, tags VARCHAR(48)[],
  status record_status NOT NULL DEFAULT 'draft', embedding VECTOR(1024) NULL,
  created_by, created_at, updated_at, deleted_at
);
CREATE TABLE mock_tests (id, public_id, format_id FK, title, is_free BOOLEAN, status record_status, created_at, updated_at);
CREATE TABLE mock_test_items (mock_test_id FK, section_order SMALLINT, item_order SMALLINT, question_id FK, PRIMARY KEY (mock_test_id, section_order, item_order));
CREATE TABLE exam_attempts (
  id, public_id, user_id FK, family exam_family, mock_test_id FK NULL, format_id FK, mode VARCHAR(16),  -- 'drill','sectional','full'
  status attempt_status, started_at, submitted_at, time_spent_seconds INT,
  overall_score NUMERIC(4,1) NULL, skill_scores JSONB NULL, created_at, updated_at
);
CREATE TABLE exam_responses (
  id, attempt_id FK, question_id FK, response JSONB NULL, audio_path TEXT NULL, transcript TEXT NULL,
  is_correct BOOLEAN NULL, auto_score NUMERIC(5,2) NULL, created_at, updated_at
);
CREATE TABLE exam_evaluations (
  id, response_id FK NULL, attempt_id FK, evaluator VARCHAR(16),  -- 'auto','ai','human'
  rubric_id FK, criteria_scores JSONB, overall NUMERIC(4,1), feedback JSONB, model VARCHAR(64), prompt_version VARCHAR(32),
  confidence NUMERIC(4,3), created_at
);
CREATE TABLE skill_progress (user_id FK, family exam_family, skill skill, estimated_score NUMERIC(4,1), attempts_count INT, updated_at, PRIMARY KEY (user_id, family, skill));
```

## 10. Interviews (Phase 3) — destination-scoped configuration

```sql
CREATE TABLE interview_types (
  id, country_id FK NOT NULL, code VARCHAR(48) NOT NULL,    -- 'uk_university_credibility','uk_pre_cas','uk_ukvi_credibility'
  name VARCHAR(191), description TEXT, default_duration_minutes SMALLINT,
  config JSONB NOT NULL,          -- question categories, weights, follow-up depth
  rubric_id FK, is_active BOOLEAN, UNIQUE(country_id, code)
);
CREATE TABLE interview_question_templates (id, interview_type_id FK, category VARCHAR(48), text TEXT, follow_up_hints JSONB, weight NUMERIC(4,2), embedding VECTOR(1024), status record_status);
CREATE TABLE interview_knowledge_docs (id, country_id FK, title, source_url, content TEXT, verified_at, status record_status);
CREATE TABLE interview_knowledge_chunks (id, doc_id FK, chunk_index INT, content TEXT, embedding VECTOR(1024));
CREATE TABLE interview_sessions (
  id, public_id, user_id FK, interview_type_id FK, course_id FK NULL, university_id FK NULL,
  context_snapshot JSONB NOT NULL,   -- profile, course, finances the student declared
  mode VARCHAR(16) NOT NULL,         -- 'voice','text'
  status interview_status, started_at, ended_at, duration_seconds INT,
  overall_score NUMERIC(5,2), criteria_scores JSONB, summary TEXT, recording_path TEXT NULL,
  created_at, updated_at
);
CREATE TABLE interview_turns (   -- partitioned monthly
  id, session_id FK, turn_index INT, role VARCHAR(16), text TEXT, audio_path TEXT NULL,
  started_at, ended_at, latency_ms INT, flags JSONB, created_at
);
CREATE TABLE interview_evaluations (id, session_id FK, rubric_id FK, criteria_scores JSONB, strengths JSONB, improvements JSONB, red_flags JSONB, model, prompt_version, created_at);
CREATE TABLE prep_plans (id, public_id, user_id FK, generated_from_log_id FK, items JSONB, status VARCHAR(16), created_at, updated_at);
```

## 11. AI operations and plans

```sql
CREATE TABLE ai_model_configs (id, feature VARCHAR(48) UNIQUE, provider VARCHAR(32), model VARCHAR(64), fallback_model VARCHAR(64), params JSONB, is_active BOOLEAN, updated_by, updated_at);
CREATE TABLE ai_prompts (id, feature VARCHAR(48), version VARCHAR(32), body TEXT, variables JSONB, is_active BOOLEAN, created_by, created_at, UNIQUE(feature, version));
CREATE TABLE ai_policies (id, code VARCHAR(48) UNIQUE, description TEXT, config JSONB, is_active BOOLEAN);  -- e.g. 'no_outcome_guarantee'
CREATE TABLE ai_usage_logs (id, user_id FK NULL, feature VARCHAR(48), model VARCHAR(64), input_tokens INT, output_tokens INT, audio_seconds NUMERIC(8,2), cost_minor BIGINT, currency CHAR(3), latency_ms INT, status VARCHAR(16), request_id VARCHAR(64), created_at);  -- partitioned monthly
CREATE TABLE plans (id, code VARCHAR(32) UNIQUE, name, price_minor, currency, interval VARCHAR(16), quotas JSONB, is_active);
CREATE TABLE subscriptions (id, user_id FK, plan_id FK, status VARCHAR(16), current_period_end TIMESTAMPTZ, provider_ref VARCHAR(191), created_at, updated_at);
CREATE TABLE usage_counters (user_id FK, feature VARCHAR(48), period_start DATE, used INT NOT NULL DEFAULT 0, PRIMARY KEY (user_id, feature, period_start));
CREATE TABLE notifications (id, user_id FK, type VARCHAR(64), data JSONB, read_at TIMESTAMPTZ NULL, created_at);
```

## 12. Relationship summary

```
countries 1─* regions 1─* cities
countries 1─1 destination_settings
countries 1─* universities 1─* university_campuses
universities 1─* courses *─* subjects
courses 1─* course_intakes
courses 1─* course_fees          (optional FK → course_intakes)
courses 1─* course_requirements  (optional FK → course_intakes, qualifications, source country)
universities 1─* scholarships *─* courses
universities 1─* accommodation_options 1─* accommodation_costs
universities 1─* university_sources / university_rankings / university_general_requirements
users 1─1 student_profiles, 1─1 student_preferences, 1─* student_test_scores
users 1─* shortlists 1─* shortlist_items *─1 courses
users 1─* university_matches *─1 courses ; *─1 recommendation_logs
consultancies *─* countries (destinations) ; 1─* services, offices, specializations ; 1─* counsellors
consultancies 1─* consultancy_leads *─1 users (requires consents row)
counsellors 1─* consultation_services 1─* consultation_bookings 1─* booking_payments
exam_formats 1─* mock_tests *─* questions ; users 1─* exam_attempts 1─* exam_responses 1─* exam_evaluations
countries 1─* interview_types 1─* interview_sessions 1─* interview_turns
```

## 13. Data retention

| Data | Retention |
|---|---|
| Interview/speaking audio | 180 days, then delete (student may delete any time) |
| Transcripts and evaluations | Life of account |
| Search logs | 13 months, anonymised (no user_id after 90 days) |
| Audit logs | 7 years |
| AI usage logs | 24 months |
| Deleted accounts | PII erased within 30 days; aggregates kept |
