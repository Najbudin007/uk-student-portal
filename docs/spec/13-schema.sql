-- InterviewReady MVP: complete PostgreSQL 16 schema, for review (docs/spec/13-mvp-architecture-schema.md).
-- GENERATED from the migrations in services/core-api/database/migrations (the source of truth) on 2026-11-30 (updated with Phase 1 account security).
-- Regenerate: php artisan migrate:fresh --drop-types --drop-views && pg_dump --schema-only --no-owner --no-privileges --no-comments <db>


-- Name: btree_gist; Type: EXTENSION; Schema: -; Owner: -

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;

-- Name: citext; Type: EXTENSION; Schema: -; Owner: -

CREATE EXTENSION IF NOT EXISTS citext WITH SCHEMA public;

-- Name: answer_verdict; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.answer_verdict AS ENUM (
    'strong',
    'adequate',
    'weak'
);

-- Name: country_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.country_status AS ENUM (
    'active',
    'inactive',
    'coming_soon'
);

-- Name: credit_reason; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.credit_reason AS ENUM (
    'free_demo',
    'purchase',
    'admin_adjustment',
    'session_start',
    'session_refund',
    'refund_reversal',
    'expiry'
);

-- Name: credit_type; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.credit_type AS ENUM (
    'demo',
    'interview'
);

-- Name: english_test; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.english_test AS ENUM (
    'ielts_academic',
    'ielts_ukvi',
    'pte_academic',
    'toefl_ibt',
    'duolingo',
    'cambridge',
    'other'
);

-- Name: evaluation_engine; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.evaluation_engine AS ENUM (
    'ai',
    'basic_fallback'
);

-- Name: evaluation_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.evaluation_status AS ENUM (
    'queued',
    'running',
    'completed',
    'failed'
);

-- Name: funding_source; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.funding_source AS ENUM (
    'family',
    'self',
    'loan',
    'scholarship',
    'mixed'
);

-- Name: interview_format; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.interview_format AS ENUM (
    'recorded',
    'live'
);

-- Name: interview_mode; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.interview_mode AS ENUM (
    'real_conditions',
    'practice'
);

-- Name: interview_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.interview_status AS ENUM (
    'scheduled',
    'in_progress',
    'completed',
    'evaluating',
    'evaluated',
    'abandoned',
    'failed'
);

-- Name: moderation_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.moderation_status AS ENUM (
    'pending',
    'approved',
    'rejected',
    'merged'
);

-- Name: order_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.order_status AS ENUM (
    'pending',
    'paid',
    'failed',
    'expired',
    'cancelled',
    'refunded',
    'partially_refunded'
);

-- Name: payment_attempt_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.payment_attempt_status AS ENUM (
    'initiated',
    'pending',
    'completed',
    'failed',
    'expired',
    'refunded'
);

-- Name: payment_event_kind; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.payment_event_kind AS ENUM (
    'redirect',
    'webhook',
    'status_lookup'
);

-- Name: payment_provider; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.payment_provider AS ENUM (
    'esewa',
    'khalti'
);

-- Name: publisher_type; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.publisher_type AS ENUM (
    'government',
    'university',
    'college',
    'agent',
    'community',
    'internal',
    'unknown'
);

-- Name: question_source_type; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.question_source_type AS ENUM (
    'official_published_guidance',
    'university_practice_question',
    'student_reported',
    'counsellor_contributed',
    'platform_generated_practice'
);

-- Name: question_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.question_status AS ENUM (
    'draft',
    'in_review',
    'approved',
    'retired'
);

-- Name: readiness_band; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.readiness_band AS ENUM (
    'not_ready',
    'borderline',
    'ready'
);

-- Name: real_interview_outcome; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.real_interview_outcome AS ENUM (
    'pass',
    'resit',
    'fail',
    'waiting',
    'prefer_not_to_say'
);

-- Name: record_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.record_status AS ENUM (
    'draft',
    'in_review',
    'published',
    'archived'
);

-- Name: recording_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.recording_status AS ENUM (
    'none',
    'pending_upload',
    'uploaded',
    'upload_failed',
    'deleted',
    'expired'
);

-- Name: refund_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.refund_status AS ENUM (
    'requested',
    'completed',
    'failed'
);

-- Name: session_end_reason; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.session_end_reason AS ENUM (
    'completed',
    'ended_by_student',
    'timed_out',
    'platform_failure'
);

-- Name: source_content_kind; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.source_content_kind AS ENUM (
    'questions',
    'topics'
);

-- Name: source_match_type; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.source_match_type AS ENUM (
    'exact',
    'adapted',
    'paraphrase'
);

-- Name: study_level; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.study_level AS ENUM (
    'undergraduate',
    'postgraduate'
);

-- Name: template_purpose; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.template_purpose AS ENUM (
    'full',
    'demo'
);

-- Name: user_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.user_status AS ENUM (
    'pending',
    'active',
    'suspended',
    'deleted'
);

-- Name: user_type; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.user_type AS ENUM (
    'student',
    'staff',
    'counsellor',
    'consultancy_user'
);

-- Name: verification_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.verification_status AS ENUM (
    'unverified',
    'verified',
    'stale',
    'disputed'
);

-- Name: assert_question_contexts_supported(bigint); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.assert_question_contexts_supported(qid bigint) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE missing TEXT;
BEGIN
  IF (SELECT status FROM interview_questions WHERE id = qid) <> 'approved' THEN RETURN; END IF;
  SELECT string_agg(t.code, ', ') INTO missing
    FROM interview_question_types qt JOIN interview_types t ON t.id = qt.interview_type_id
   WHERE qt.question_id = qid AND NOT EXISTS (
         SELECT 1 FROM question_source_links l
         JOIN question_source_interview_types sit ON sit.source_id = l.source_id AND sit.interview_type_id = qt.interview_type_id
         JOIN question_sources s ON s.id = l.source_id AND s.deleted_at IS NULL AND s.verification_status = 'verified'
         WHERE l.question_id = qid);
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'Question % is tagged for % but no verified source covers that interview', qid, missing USING ERRCODE = 'check_violation';
  END IF;
END $$;

-- Name: check_question_contexts(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.check_question_contexts() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF TG_TABLE_NAME = 'interview_question_types' THEN PERFORM assert_question_contexts_supported(NEW.question_id);
  ELSE PERFORM assert_question_contexts_supported(NEW.id); END IF;
  RETURN NULL;
END $$;

-- Name: credit_ledger_apply_balance(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.credit_ledger_apply_balance() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  -- Ensure the row exists first: a CHECK is evaluated on the proposed INSERT row before ON CONFLICT applies,
  -- so inserting a negative delta directly would fail even when the student has credit.
  INSERT INTO credit_balances (user_id, credit_type, balance) VALUES (NEW.user_id, NEW.credit_type, 0)
  ON CONFLICT (user_id, credit_type) DO NOTHING;
  UPDATE credit_balances SET balance = balance + NEW.delta, updated_at = now()
   WHERE user_id = NEW.user_id AND credit_type = NEW.credit_type;   -- CHECK (balance >= 0) stops overspending
  RETURN NEW;
END $$;

-- Name: credit_ledger_check_draw(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.credit_ledger_check_draw() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE lot credit_ledger%ROWTYPE; remaining INT;
BEGIN
  IF NEW.delta > 0 OR NEW.lot_id IS NULL THEN RETURN NEW; END IF;   -- a draw without a lot fails CHECK grants_are_lots
  SELECT * INTO lot FROM credit_ledger WHERE id = NEW.lot_id FOR UPDATE;
  IF lot.id IS NULL OR lot.delta <= 0 OR lot.user_id <> NEW.user_id OR lot.credit_type <> NEW.credit_type THEN
    RAISE EXCEPTION 'Invalid credit lot %', NEW.lot_id USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.reason <> 'expiry' AND lot.expires_at IS NOT NULL AND lot.expires_at <= now() THEN
    RAISE EXCEPTION 'Credit lot % has expired', NEW.lot_id USING ERRCODE = 'check_violation';
  END IF;
  SELECT lot.delta + COALESCE(sum(delta), 0) INTO remaining FROM credit_ledger WHERE lot_id = NEW.lot_id;
  IF remaining + NEW.delta < 0 THEN
    RAISE EXCEPTION 'Credit lot % has % left', NEW.lot_id, remaining USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- Name: credit_ledger_check_session_type(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.credit_ledger_check_session_type() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE p template_purpose;
BEGIN
  IF NEW.reason NOT IN ('session_start','session_refund') THEN RETURN NEW; END IF;
  SELECT t.purpose INTO p FROM interview_sessions s JOIN interview_templates t ON t.id = s.template_id WHERE s.id = NEW.session_id;
  IF (p = 'demo') <> (NEW.credit_type = 'demo') THEN
    RAISE EXCEPTION 'A % credit cannot pay for a % session', NEW.credit_type, p USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- Name: enforce_answer_attempts(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.enforce_answer_attempts() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE m interview_mode;
BEGIN
  SELECT s.mode INTO m FROM interview_session_questions q JOIN interview_sessions s ON s.id = q.session_id
   WHERE q.id = NEW.session_question_id;
  IF m = 'real_conditions' AND NEW.attempt_no > 1 THEN
    RAISE EXCEPTION 'Re-recording is not allowed in real-conditions mode' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- Name: forbid_update_delete(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.forbid_update_delete() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN RAISE EXCEPTION '% is append-only (% blocked)', TG_TABLE_NAME, TG_OP USING ERRCODE = 'restrict_violation'; END $$;

-- Name: set_updated_at(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

-- Name: ai_prompts; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.ai_prompts (
    id bigint NOT NULL,
    feature character varying(48) NOT NULL,
    version character varying(32) NOT NULL,
    body text NOT NULL,
    variables jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: ai_prompts_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.ai_prompts ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.ai_prompts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: ai_usage_logs; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.ai_usage_logs (
    id bigint NOT NULL,
    user_id bigint,
    session_id bigint,
    feature character varying(48) NOT NULL,
    model character varying(64) NOT NULL,
    input_tokens integer DEFAULT 0 NOT NULL,
    output_tokens integer DEFAULT 0 NOT NULL,
    audio_seconds numeric(8,2),
    cost_minor bigint,
    currency character(3),
    latency_ms integer,
    status character varying(16) NOT NULL,
    request_id character varying(64),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ai_usage_logs_cost_minor_check CHECK ((cost_minor >= 0))
)
PARTITION BY RANGE (created_at);

-- Name: ai_usage_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.ai_usage_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: ai_usage_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -

ALTER SEQUENCE public.ai_usage_logs_id_seq OWNED BY public.ai_usage_logs.id;

-- Name: ai_usage_logs_default; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.ai_usage_logs_default (
    id bigint DEFAULT nextval('public.ai_usage_logs_id_seq'::regclass) NOT NULL,
    user_id bigint,
    session_id bigint,
    feature character varying(48) NOT NULL,
    model character varying(64) NOT NULL,
    input_tokens integer DEFAULT 0 NOT NULL,
    output_tokens integer DEFAULT 0 NOT NULL,
    audio_seconds numeric(8,2),
    cost_minor bigint,
    currency character(3),
    latency_ms integer,
    status character varying(16) NOT NULL,
    request_id character varying(64),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ai_usage_logs_cost_minor_check CHECK ((cost_minor >= 0))
);

-- Name: application_profiles; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.application_profiles (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    user_id bigint NOT NULL,
    study_level public.study_level NOT NULL,
    university_id bigint,
    university_name character varying(200) NOT NULL,
    course_name character varying(200) NOT NULL,
    city character varying(100) NOT NULL,
    intake_year smallint NOT NULL,
    intake_month smallint NOT NULL,
    course_length_months smallint,
    modules text[] DEFAULT '{}'::text[] NOT NULL,
    currency character(3) NOT NULL,
    tuition_minor bigint NOT NULL,
    deposit_paid_minor bigint,
    scholarship_minor bigint,
    funding_source public.funding_source NOT NULL,
    sponsor_relation character varying(60),
    sponsor_occupation character varying(100),
    previous_qualification character varying(150) NOT NULL,
    previous_institution character varying(200) NOT NULL,
    previous_grade character varying(40),
    completed_year smallint NOT NULL,
    gap_explanation character varying(1000),
    work_experience character varying(1000),
    english_test character varying(60),
    accommodation_plan character varying(500),
    career_goal character varying(1000) NOT NULL,
    other_universities character varying(500),
    previous_refusals boolean NOT NULL,
    refusal_details character varying(300),
    family_in_uk boolean NOT NULL,
    plans_dependants boolean NOT NULL,
    last_used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT application_profiles_completed_year_check CHECK (((completed_year >= 1970) AND (completed_year <= 2100))),
    CONSTRAINT application_profiles_course_length_months_check CHECK (((course_length_months >= 1) AND (course_length_months <= 96))),
    CONSTRAINT application_profiles_deposit_paid_minor_check CHECK ((deposit_paid_minor >= 0)),
    CONSTRAINT application_profiles_intake_month_check CHECK (((intake_month >= 1) AND (intake_month <= 12))),
    CONSTRAINT application_profiles_intake_year_check CHECK (((intake_year >= 2024) AND (intake_year <= 2100))),
    CONSTRAINT application_profiles_modules_check CHECK ((cardinality(modules) <= 6)),
    CONSTRAINT application_profiles_scholarship_minor_check CHECK ((scholarship_minor >= 0)),
    CONSTRAINT application_profiles_tuition_minor_check CHECK ((tuition_minor >= 0)),
    CONSTRAINT refusal_details_only_with_refusal CHECK ((previous_refusals OR (refusal_details IS NULL)))
);

-- Name: application_profiles_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.application_profiles ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.application_profiles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.audit_logs (
    id bigint NOT NULL,
    actor_id bigint,
    actor_type character varying(32) NOT NULL,
    action character varying(100) NOT NULL,
    subject_type character varying(100),
    subject_id bigint,
    reason text,
    before jsonb,
    after jsonb,
    ip inet,
    user_agent text,
    request_id character varying(64),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
)
PARTITION BY RANGE (created_at);

-- Name: audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.audit_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -

ALTER SEQUENCE public.audit_logs_id_seq OWNED BY public.audit_logs.id;

-- Name: audit_logs_default; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.audit_logs_default (
    id bigint DEFAULT nextval('public.audit_logs_id_seq'::regclass) NOT NULL,
    actor_id bigint,
    actor_type character varying(32) NOT NULL,
    action character varying(100) NOT NULL,
    subject_type character varying(100),
    subject_id bigint,
    reason text,
    before jsonb,
    after jsonb,
    ip inet,
    user_agent text,
    request_id character varying(64),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: consents; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.consents (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    type character varying(64) NOT NULL,
    version character varying(16) NOT NULL,
    granted boolean NOT NULL,
    subject_type character varying(64),
    subject_id bigint,
    ip inet,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT consents_type_check CHECK (((type)::text = ANY ((ARRAY['terms'::character varying, 'privacy'::character varying, 'marketing'::character varying, 'ai_processing'::character varying, 'recording'::character varying, 'session_review'::character varying])::text[])))
);

-- Name: consents_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.consents ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.consents_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: countries; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.countries (
    id bigint NOT NULL,
    iso2 character(2) NOT NULL,
    iso3 character(3) NOT NULL,
    name character varying(128) NOT NULL,
    slug character varying(128) NOT NULL,
    default_currency character(3) NOT NULL,
    is_destination boolean DEFAULT false NOT NULL,
    is_source boolean DEFAULT true NOT NULL,
    status public.country_status DEFAULT 'inactive'::public.country_status NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT countries_iso2_check CHECK ((iso2 ~ '^[A-Z]{2}$'::text)),
    CONSTRAINT countries_iso3_check CHECK ((iso3 ~ '^[A-Z]{3}$'::text))
);

-- Name: countries_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.countries ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.countries_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: credit_balances; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.credit_balances (
    user_id bigint NOT NULL,
    credit_type public.credit_type NOT NULL,
    balance integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT credit_balances_balance_check CHECK ((balance >= 0))
);

-- Name: credit_ledger; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.credit_ledger (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    user_id bigint NOT NULL,
    credit_type public.credit_type NOT NULL,
    delta integer NOT NULL,
    reason public.credit_reason NOT NULL,
    lot_id bigint,
    order_item_id bigint,
    session_id bigint,
    refund_id bigint,
    adjusted_by bigint,
    note character varying(300),
    expires_at timestamp with time zone,
    idempotency_key character varying(120) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT adjustment_has_actor_and_note CHECK (((reason <> 'admin_adjustment'::public.credit_reason) OR ((adjusted_by IS NOT NULL) AND (note IS NOT NULL)))),
    CONSTRAINT credit_ledger_delta_check CHECK ((delta <> 0)),
    CONSTRAINT demo_credits_are_never_sold CHECK (((reason <> 'purchase'::public.credit_reason) OR (credit_type <> 'demo'::public.credit_type))),
    CONSTRAINT expiry_is_negative CHECK (((reason <> 'expiry'::public.credit_reason) OR (delta < 0))),
    CONSTRAINT free_demo_is_one_credit CHECK (((reason <> 'free_demo'::public.credit_reason) OR ((delta = 1) AND (credit_type = 'demo'::public.credit_type)))),
    CONSTRAINT grants_are_lots CHECK (((delta > 0) = (lot_id IS NULL))),
    CONSTRAINT only_grants_expire CHECK (((delta > 0) OR (expires_at IS NULL))),
    CONSTRAINT purchase_has_item CHECK (((reason <> 'purchase'::public.credit_reason) OR ((delta > 0) AND (order_item_id IS NOT NULL)))),
    CONSTRAINT refund_reversal_has_refund CHECK (((reason <> 'refund_reversal'::public.credit_reason) OR ((delta < 0) AND (refund_id IS NOT NULL)))),
    CONSTRAINT session_refund_returns_one CHECK (((reason <> 'session_refund'::public.credit_reason) OR ((delta = 1) AND (session_id IS NOT NULL)))),
    CONSTRAINT session_start_consumes_one CHECK (((reason <> 'session_start'::public.credit_reason) OR ((delta = '-1'::integer) AND (session_id IS NOT NULL))))
);

-- Name: credit_ledger_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.credit_ledger ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.credit_ledger_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: currencies; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.currencies (
    code character(3) NOT NULL,
    name character varying(64) NOT NULL,
    minor_unit smallint DEFAULT 2 NOT NULL,
    symbol character varying(8) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT currencies_code_check CHECK ((code ~ '^[A-Z]{3}$'::text)),
    CONSTRAINT currencies_minor_unit_check CHECK (((minor_unit >= 0) AND (minor_unit <= 4)))
);

-- Name: destination_settings; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.destination_settings (
    id bigint NOT NULL,
    country_id bigint NOT NULL,
    staleness_days integer DEFAULT 180 NOT NULL,
    academic_year_start_month smallint DEFAULT 9 NOT NULL,
    intake_months smallint[] DEFAULT '{1,5,9}'::smallint[] NOT NULL,
    supported_english_tests public.english_test[] DEFAULT '{}'::public.english_test[] NOT NULL,
    living_cost_guidance jsonb DEFAULT '{}'::jsonb NOT NULL,
    visa_guidance_url text,
    features jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT destination_settings_academic_year_start_month_check CHECK (((academic_year_start_month >= 1) AND (academic_year_start_month <= 12))),
    CONSTRAINT destination_settings_staleness_days_check CHECK ((staleness_days > 0))
);

-- Name: destination_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.destination_settings ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.destination_settings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: evaluation_reviews; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.evaluation_reviews (
    id bigint NOT NULL,
    evaluation_id bigint NOT NULL,
    reviewer_id bigint NOT NULL,
    reason text NOT NULL,
    overall_score_override smallint,
    criteria_overrides jsonb,
    comment text,
    visible_to_student boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT evaluation_reviews_overall_score_override_check CHECK (((overall_score_override >= 0) AND (overall_score_override <= 100))),
    CONSTRAINT evaluation_reviews_reason_check CHECK ((length(TRIM(BOTH FROM reason)) > 0))
);

-- Name: evaluation_reviews_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.evaluation_reviews ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.evaluation_reviews_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: evaluation_rubrics; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.evaluation_rubrics (
    id bigint NOT NULL,
    code character varying(48) NOT NULL,
    version integer NOT NULL,
    criteria jsonb NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT evaluation_rubrics_version_check CHECK ((version >= 1))
);

-- Name: evaluation_rubrics_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.evaluation_rubrics ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.evaluation_rubrics_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: failed_jobs; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.failed_jobs (
    id bigint NOT NULL,
    uuid character varying(255) NOT NULL,
    connection text NOT NULL,
    queue text NOT NULL,
    payload text NOT NULL,
    exception text NOT NULL,
    failed_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: failed_jobs_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.failed_jobs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.failed_jobs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: feature_flags; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.feature_flags (
    key character varying(100) NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    rules jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: free_demo_claims; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.free_demo_claims (
    claim_hash character(64) NOT NULL,
    user_id bigint NOT NULL,
    claimed_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: interview_answer_feedback; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_answer_feedback (
    id bigint NOT NULL,
    evaluation_id bigint NOT NULL,
    session_question_id bigint NOT NULL,
    score smallint NOT NULL,
    verdict public.answer_verdict NOT NULL,
    feedback text NOT NULL,
    should_cover jsonb DEFAULT '[]'::jsonb NOT NULL,
    keep_phrases jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT interview_answer_feedback_score_check CHECK (((score >= 0) AND (score <= 100)))
);

-- Name: interview_answer_feedback_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_answer_feedback ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_answer_feedback_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_answer_transcripts; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_answer_transcripts (
    id bigint NOT NULL,
    answer_id bigint NOT NULL,
    provider character varying(40) NOT NULL,
    language character varying(10) DEFAULT 'en'::character varying NOT NULL,
    text text NOT NULL,
    confidence numeric(4,3),
    word_count integer DEFAULT 0 NOT NULL,
    words_per_minute numeric(6,2),
    filler_count integer DEFAULT 0 NOT NULL,
    segments jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT interview_answer_transcripts_confidence_check CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric))),
    CONSTRAINT interview_answer_transcripts_filler_count_check CHECK ((filler_count >= 0)),
    CONSTRAINT interview_answer_transcripts_word_count_check CHECK ((word_count >= 0))
);

-- Name: interview_answer_transcripts_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_answer_transcripts ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_answer_transcripts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_answers; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_answers (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    session_question_id bigint NOT NULL,
    attempt_no smallint DEFAULT 1 NOT NULL,
    is_submitted boolean DEFAULT false NOT NULL,
    duration_ms integer,
    recording_status public.recording_status DEFAULT 'pending_upload'::public.recording_status NOT NULL,
    recording_key text,
    recording_mime character varying(60),
    recording_bytes bigint,
    recording_sha256 character(64),
    uploaded_at timestamp with time zone,
    recording_expires_at timestamp with time zone,
    recording_deleted_at timestamp with time zone,
    transcript_flagged_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT deleted_has_time CHECK (((recording_status <> ALL (ARRAY['deleted'::public.recording_status, 'expired'::public.recording_status])) OR (recording_deleted_at IS NOT NULL))),
    CONSTRAINT interview_answers_attempt_no_check CHECK (((attempt_no >= 1) AND (attempt_no <= 3))),
    CONSTRAINT interview_answers_duration_ms_check CHECK ((duration_ms >= 0)),
    CONSTRAINT interview_answers_recording_bytes_check CHECK (((recording_bytes >= 1) AND (recording_bytes <= 62914560))),
    CONSTRAINT interview_answers_recording_key_check CHECK (((recording_key IS NULL) OR (recording_key !~ '^[a-z]+://'::text))),
    CONSTRAINT interview_answers_recording_mime_check CHECK (((recording_mime IS NULL) OR ((recording_mime)::text ~ '^(video|audio)/(webm|mp4)'::text))),
    CONSTRAINT removed_has_no_object CHECK (((recording_status <> ALL (ARRAY['deleted'::public.recording_status, 'expired'::public.recording_status, 'none'::public.recording_status])) OR (recording_key IS NULL))),
    CONSTRAINT uploaded_has_object CHECK (((recording_status <> 'uploaded'::public.recording_status) OR ((recording_key IS NOT NULL) AND (uploaded_at IS NOT NULL) AND (recording_expires_at IS NOT NULL))))
);

-- Name: interview_answers_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_answers ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_answers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_evaluations; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_evaluations (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    session_id bigint NOT NULL,
    rubric_id bigint NOT NULL,
    engine public.evaluation_engine NOT NULL,
    model character varying(64),
    prompt_version character varying(32),
    status public.evaluation_status DEFAULT 'queued'::public.evaluation_status NOT NULL,
    attempt smallint DEFAULT 1 NOT NULL,
    is_current boolean DEFAULT false NOT NULL,
    overall_score smallint,
    readiness public.readiness_band,
    criteria_scores jsonb DEFAULT '[]'::jsonb NOT NULL,
    strengths jsonb DEFAULT '[]'::jsonb NOT NULL,
    improvements jsonb DEFAULT '[]'::jsonb NOT NULL,
    red_flags jsonb DEFAULT '[]'::jsonb NOT NULL,
    prep_plan jsonb DEFAULT '[]'::jsonb NOT NULL,
    recommended_question_ids bigint[] DEFAULT '{}'::bigint[] NOT NULL,
    confidence numeric(4,3),
    needs_review boolean DEFAULT false NOT NULL,
    error_code character varying(64),
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ai_engine_has_model CHECK (((engine <> 'ai'::public.evaluation_engine) OR (status <> 'completed'::public.evaluation_status) OR ((model IS NOT NULL) AND (prompt_version IS NOT NULL)))),
    CONSTRAINT completed_has_scores CHECK (((status <> 'completed'::public.evaluation_status) OR ((overall_score IS NOT NULL) AND (readiness IS NOT NULL) AND (completed_at IS NOT NULL)))),
    CONSTRAINT current_is_completed CHECK (((NOT is_current) OR (status = 'completed'::public.evaluation_status))),
    CONSTRAINT interview_evaluations_attempt_check CHECK (((attempt >= 1) AND (attempt <= 5))),
    CONSTRAINT interview_evaluations_confidence_check CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric))),
    CONSTRAINT interview_evaluations_overall_score_check CHECK (((overall_score >= 0) AND (overall_score <= 100)))
);

-- Name: interview_evaluations_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_evaluations ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_evaluations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_question_types; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_question_types (
    question_id bigint NOT NULL,
    interview_type_id bigint NOT NULL
);

-- Name: interview_questions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_questions (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    key character varying(100),
    topic_id bigint NOT NULL,
    difficulty smallint,
    study_level public.study_level,
    university_id bigint,
    subject_area character varying(100),
    status public.question_status DEFAULT 'draft'::public.question_status NOT NULL,
    current_version_id bigint,
    reviewed_by bigint,
    reviewed_at timestamp with time zone,
    created_by bigint,
    updated_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT approved_needs_reviewer CHECK (((status <> 'approved'::public.question_status) OR ((reviewed_by IS NOT NULL) AND (reviewed_at IS NOT NULL) AND (current_version_id IS NOT NULL)))),
    CONSTRAINT interview_questions_difficulty_check CHECK (((difficulty >= 1) AND (difficulty <= 3)))
);

-- Name: question_source_interview_types; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.question_source_interview_types (
    source_id bigint NOT NULL,
    interview_type_id bigint NOT NULL
);

-- Name: question_source_links; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.question_source_links (
    id bigint NOT NULL,
    question_id bigint NOT NULL,
    source_id bigint NOT NULL,
    match_type public.source_match_type NOT NULL,
    source_text text NOT NULL,
    source_locator character varying(200),
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: question_sources; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.question_sources (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    key character varying(100) NOT NULL,
    title character varying(255) NOT NULL,
    source_type public.question_source_type NOT NULL,
    publisher_name character varying(200),
    publisher_type public.publisher_type DEFAULT 'unknown'::public.publisher_type NOT NULL,
    university_id bigint,
    content_kind public.source_content_kind NOT NULL,
    source_url text,
    claim text NOT NULL,
    reports_asked boolean DEFAULT false NOT NULL,
    reported_period character(7),
    document_version character varying(60),
    captured_at timestamp with time zone DEFAULT now() NOT NULL,
    notes text,
    verification_status public.verification_status DEFAULT 'unverified'::public.verification_status NOT NULL,
    verified_at timestamp with time zone,
    verified_by bigint,
    verification_note text,
    submitted_by_user_id bigint,
    created_by bigint,
    updated_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT platform_questions_never_asked CHECK (((source_type <> 'platform_generated_practice'::public.question_source_type) OR (NOT reports_asked))),
    CONSTRAINT published_verified_needs_url_and_publisher CHECK (((verification_status <> 'verified'::public.verification_status) OR (source_type <> ALL (ARRAY['official_published_guidance'::public.question_source_type, 'university_practice_question'::public.question_source_type])) OR ((source_url IS NOT NULL) AND (publisher_name IS NOT NULL)))),
    CONSTRAINT question_sources_reported_period_check CHECK ((reported_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'::text)),
    CONSTRAINT question_sources_source_url_check CHECK (((source_url IS NULL) OR (source_url ~ '^https?://'::text))),
    CONSTRAINT reports_are_asked CHECK (((source_type <> ALL (ARRAY['student_reported'::public.question_source_type, 'counsellor_contributed'::public.question_source_type])) OR reports_asked)),
    CONSTRAINT reports_need_period_when_verified CHECK (((verification_status <> 'verified'::public.verification_status) OR (source_type <> ALL (ARRAY['student_reported'::public.question_source_type, 'counsellor_contributed'::public.question_source_type])) OR (reported_period IS NOT NULL))),
    CONSTRAINT verified_needs_who_and_when CHECK (((verification_status <> 'verified'::public.verification_status) OR ((verified_at IS NOT NULL) AND (verified_by IS NOT NULL))))
);

-- Name: interview_question_provenance; Type: VIEW; Schema: public; Owner: -

CREATE VIEW public.interview_question_provenance AS
 SELECT q.id AS question_id,
    qt.interview_type_id,
    count(s.id) FILTER (WHERE c.in_ctx) AS source_count,
    count(s.id) FILTER (WHERE (c.in_ctx AND (s.verification_status = 'verified'::public.verification_status))) AS verified_source_count,
    COALESCE(bool_or(c.in_ctx), false) AS context_supported,
    COALESCE(bool_or((c.in_ctx AND (s.verification_status = 'verified'::public.verification_status) AND s.reports_asked)), false) AS reported_as_asked,
    COALESCE(bool_or((c.in_ctx AND (s.verification_status = 'verified'::public.verification_status) AND (s.source_type <> 'platform_generated_practice'::public.question_source_type))), false) AS counts_as_sourced,
    (array_agg(s.id ORDER BY s.reports_asked DESC, (array_position(ARRAY['official_published_guidance'::public.question_source_type, 'student_reported'::public.question_source_type, 'counsellor_contributed'::public.question_source_type, 'university_practice_question'::public.question_source_type, 'platform_generated_practice'::public.question_source_type], s.source_type)), s.verified_at DESC) FILTER (WHERE (c.in_ctx AND (s.verification_status = 'verified'::public.verification_status) AND (s.source_type <> 'platform_generated_practice'::public.question_source_type))))[1] AS badge_source_id
   FROM ((((public.interview_questions q
     JOIN public.interview_question_types qt ON ((qt.question_id = q.id)))
     LEFT JOIN public.question_source_links l ON ((l.question_id = q.id)))
     LEFT JOIN public.question_sources s ON (((s.id = l.source_id) AND (s.deleted_at IS NULL))))
     LEFT JOIN LATERAL ( SELECT (EXISTS ( SELECT 1
                   FROM public.question_source_interview_types sit
                  WHERE ((sit.source_id = s.id) AND (sit.interview_type_id = qt.interview_type_id)))) AS in_ctx) c ON (true))
  WHERE (q.deleted_at IS NULL)
  GROUP BY q.id, qt.interview_type_id;

-- Name: interview_question_versions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_question_versions (
    id bigint NOT NULL,
    question_id bigint NOT NULL,
    version integer NOT NULL,
    text character varying(500) NOT NULL,
    condition jsonb DEFAULT '{}'::jsonb NOT NULL,
    what_assessors_look_for text,
    follow_up_hints jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT interview_question_versions_version_check CHECK ((version >= 1))
);

-- Name: interview_question_versions_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_question_versions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_question_versions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_questions_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_questions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_questions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_session_questions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_session_questions (
    id bigint NOT NULL,
    session_id bigint NOT NULL,
    "position" smallint NOT NULL,
    question_id bigint,
    question_version_id bigint,
    parent_id bigint,
    is_follow_up boolean DEFAULT false NOT NULL,
    topic_id bigint NOT NULL,
    text_shown character varying(1000) NOT NULL,
    shown_at timestamp with time zone,
    answer_started_at timestamp with time zone,
    answer_ended_at timestamp with time zone,
    timed_out boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT answer_times_ordered CHECK (((answer_ended_at IS NULL) OR (answer_started_at IS NULL) OR (answer_ended_at >= answer_started_at))),
    CONSTRAINT bank_question_has_version CHECK ((is_follow_up OR ((question_id IS NOT NULL) AND (question_version_id IS NOT NULL)))),
    CONSTRAINT follow_up_has_parent CHECK ((is_follow_up = (parent_id IS NOT NULL))),
    CONSTRAINT interview_session_questions_position_check CHECK (("position" >= 1))
);

-- Name: interview_session_questions_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_session_questions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_session_questions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_sessions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_sessions (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    user_id bigint NOT NULL,
    application_profile_id bigint NOT NULL,
    interview_type_id bigint NOT NULL,
    template_id bigint NOT NULL,
    template_snapshot jsonb NOT NULL,
    context_snapshot jsonb NOT NULL,
    format public.interview_format NOT NULL,
    mode public.interview_mode DEFAULT 'real_conditions'::public.interview_mode NOT NULL,
    status public.interview_status DEFAULT 'scheduled'::public.interview_status NOT NULL,
    seed character varying(32) NOT NULL,
    first_question_shown_at timestamp with time zone,
    ended_at timestamp with time zone,
    end_reason public.session_end_reason,
    last_activity_at timestamp with time zone,
    tab_leave_count integer DEFAULT 0 NOT NULL,
    flagged_for_review_at timestamp with time zone,
    flag_reason character varying(1000),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ended_needs_reason CHECK (((ended_at IS NULL) = (end_reason IS NULL))),
    CONSTRAINT interview_sessions_tab_leave_count_check CHECK ((tab_leave_count >= 0))
);

-- Name: interview_sessions_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_sessions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_sessions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_template_slots; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_template_slots (
    id bigint NOT NULL,
    template_id bigint NOT NULL,
    "position" smallint NOT NULL,
    topic_id bigint NOT NULL,
    question_count smallint DEFAULT 1 NOT NULL,
    min_difficulty smallint,
    max_difficulty smallint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT interview_template_slots_check CHECK (((min_difficulty IS NULL) OR (max_difficulty IS NULL) OR (min_difficulty <= max_difficulty))),
    CONSTRAINT interview_template_slots_max_difficulty_check CHECK (((max_difficulty >= 1) AND (max_difficulty <= 3))),
    CONSTRAINT interview_template_slots_min_difficulty_check CHECK (((min_difficulty >= 1) AND (min_difficulty <= 3))),
    CONSTRAINT interview_template_slots_position_check CHECK (("position" >= 1)),
    CONSTRAINT interview_template_slots_question_count_check CHECK ((question_count >= 1))
);

-- Name: interview_template_slots_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_template_slots ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_template_slots_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_templates; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_templates (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    key character varying(100),
    interview_type_id bigint NOT NULL,
    university_id bigint,
    name character varying(160) NOT NULL,
    format public.interview_format NOT NULL,
    purpose public.template_purpose DEFAULT 'full'::public.template_purpose NOT NULL,
    question_count smallint NOT NULL,
    prep_seconds smallint NOT NULL,
    answer_seconds smallint NOT NULL,
    max_follow_ups smallint DEFAULT 0 NOT NULL,
    id_check boolean DEFAULT true NOT NULL,
    shuffle_after_intro boolean DEFAULT false NOT NULL,
    prefer_university_questions boolean DEFAULT false NOT NULL,
    expected_minutes smallint,
    platform character varying(60),
    source_url text,
    verification_status public.verification_status DEFAULT 'unverified'::public.verification_status NOT NULL,
    verified_at timestamp with time zone,
    verified_by bigint,
    status public.record_status DEFAULT 'draft'::public.record_status NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by bigint,
    updated_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT interview_templates_answer_seconds_check CHECK (((answer_seconds >= 10) AND (answer_seconds <= 600))),
    CONSTRAINT interview_templates_expected_minutes_check CHECK (((expected_minutes >= 1) AND (expected_minutes <= 120))),
    CONSTRAINT interview_templates_max_follow_ups_check CHECK (((max_follow_ups >= 0) AND (max_follow_ups <= 10))),
    CONSTRAINT interview_templates_prep_seconds_check CHECK (((prep_seconds >= 0) AND (prep_seconds <= 300))),
    CONSTRAINT interview_templates_question_count_check CHECK (((question_count >= 1) AND (question_count <= 30))),
    CONSTRAINT recorded_has_no_follow_ups CHECK (((format = 'live'::public.interview_format) OR (max_follow_ups = 0))),
    CONSTRAINT university_template_verified_before_publish CHECK (((university_id IS NULL) OR (status <> 'published'::public.record_status) OR ((verification_status = 'verified'::public.verification_status) AND (source_url IS NOT NULL) AND (verified_by IS NOT NULL))))
);

-- Name: interview_templates_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_templates ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_templates_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_topics; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_topics (
    id bigint NOT NULL,
    code character varying(48) NOT NULL,
    label character varying(100) NOT NULL,
    country_id bigint,
    display_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: interview_topics_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_topics ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_topics_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: interview_types; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.interview_types (
    id bigint NOT NULL,
    country_id bigint NOT NULL,
    code character varying(48) NOT NULL,
    name character varying(120) NOT NULL,
    run_by character varying(200) NOT NULL,
    description text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: interview_types_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.interview_types ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interview_types_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: login_attempts; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.login_attempts (
    id bigint NOT NULL,
    method character varying(16) NOT NULL,
    identifier_hash character(64) NOT NULL,
    ip inet,
    succeeded boolean NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT login_attempts_method_check CHECK (((method)::text = ANY ((ARRAY['otp'::character varying, 'google'::character varying, 'password'::character varying, 'mfa'::character varying])::text[])))
)
PARTITION BY RANGE (created_at);

-- Name: login_attempts_id_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.login_attempts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: login_attempts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -

ALTER SEQUENCE public.login_attempts_id_seq OWNED BY public.login_attempts.id;

-- Name: login_attempts_default; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.login_attempts_default (
    id bigint DEFAULT nextval('public.login_attempts_id_seq'::regclass) NOT NULL,
    method character varying(16) NOT NULL,
    identifier_hash character(64) NOT NULL,
    ip inet,
    succeeded boolean NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT login_attempts_method_check CHECK (((method)::text = ANY ((ARRAY['otp'::character varying, 'google'::character varying, 'password'::character varying, 'mfa'::character varying])::text[])))
);

-- Name: mfa_challenges; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.mfa_challenges (
    token_hash character(64) NOT NULL,
    user_id bigint NOT NULL,
    purpose character varying(8) NOT NULL,
    secret_encrypted text,
    attempts smallint DEFAULT 0 NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT mfa_challenges_check CHECK ((((purpose)::text <> 'enrol'::text) OR (secret_encrypted IS NOT NULL))),
    CONSTRAINT mfa_challenges_purpose_check CHECK (((purpose)::text = ANY ((ARRAY['verify'::character varying, 'enrol'::character varying])::text[])))
);

-- Name: migrations; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.migrations (
    id integer NOT NULL,
    migration character varying(255) NOT NULL,
    batch integer NOT NULL
);

-- Name: migrations_id_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: migrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -

ALTER SEQUENCE public.migrations_id_seq OWNED BY public.migrations.id;

-- Name: model_has_permissions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.model_has_permissions (
    permission_id bigint NOT NULL,
    model_type character varying(255) NOT NULL,
    model_id bigint NOT NULL
);

-- Name: model_has_roles; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.model_has_roles (
    role_id bigint NOT NULL,
    model_type character varying(255) NOT NULL,
    model_id bigint NOT NULL
);

-- Name: order_items; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.order_items (
    id bigint NOT NULL,
    order_id bigint NOT NULL,
    product_id bigint NOT NULL,
    price_id bigint NOT NULL,
    quantity smallint NOT NULL,
    unit_amount_minor bigint NOT NULL,
    line_total_minor bigint NOT NULL,
    credits_per_unit smallint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT order_items_check CHECK ((line_total_minor = (unit_amount_minor * quantity))),
    CONSTRAINT order_items_credits_per_unit_check CHECK ((credits_per_unit > 0)),
    CONSTRAINT order_items_quantity_check CHECK (((quantity >= 1) AND (quantity <= 20))),
    CONSTRAINT order_items_unit_amount_minor_check CHECK ((unit_amount_minor > 0))
);

-- Name: order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.order_items ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.order_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: orders; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.orders (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    user_id bigint NOT NULL,
    status public.order_status DEFAULT 'pending'::public.order_status NOT NULL,
    currency character(3) NOT NULL,
    subtotal_minor bigint NOT NULL,
    discount_minor bigint DEFAULT 0 NOT NULL,
    total_minor bigint NOT NULL,
    idempotency_key character varying(80) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    paid_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT orders_discount_minor_check CHECK ((discount_minor >= 0)),
    CONSTRAINT orders_paid_has_time CHECK (((status <> ALL (ARRAY['paid'::public.order_status, 'refunded'::public.order_status, 'partially_refunded'::public.order_status])) OR (paid_at IS NOT NULL))),
    CONSTRAINT orders_subtotal_minor_check CHECK ((subtotal_minor >= 0)),
    CONSTRAINT orders_total_is_subtotal_minus_discount CHECK ((total_minor = (subtotal_minor - discount_minor))),
    CONSTRAINT orders_total_minor_check CHECK ((total_minor >= 0))
);

-- Name: orders_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.orders ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.orders_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: otp_challenges; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.otp_challenges (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    phone_e164 character varying(16) NOT NULL,
    purpose character varying(16) NOT NULL,
    user_id bigint,
    code_hmac character(64) NOT NULL,
    channel character varying(16) NOT NULL,
    provider character varying(32) NOT NULL,
    provider_ref character varying(191),
    delivery_status character varying(16),
    attempts smallint DEFAULT 0 NOT NULL,
    send_count smallint DEFAULT 1 NOT NULL,
    ip inet,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    locked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT otp_challenges_channel_check CHECK (((channel)::text = ANY ((ARRAY['sms'::character varying, 'whatsapp'::character varying])::text[]))),
    CONSTRAINT otp_challenges_purpose_check CHECK (((purpose)::text = ANY ((ARRAY['login'::character varying, 'link_phone'::character varying, 'change_phone'::character varying, 'reauth'::character varying])::text[])))
);

-- Name: otp_challenges_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.otp_challenges ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.otp_challenges_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: password_reset_tokens; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.password_reset_tokens (
    email public.citext NOT NULL,
    token_hash character(64) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: payment_attempts; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.payment_attempts (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    order_id bigint NOT NULL,
    provider public.payment_provider NOT NULL,
    provider_ref character varying(191),
    amount_minor bigint NOT NULL,
    currency character(3) NOT NULL,
    status public.payment_attempt_status DEFAULT 'initiated'::public.payment_attempt_status NOT NULL,
    raw_request jsonb,
    raw_response jsonb,
    verification_payload jsonb,
    verified_at timestamp with time zone,
    failure_reason character varying(200),
    expires_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT completed_is_verified CHECK (((status <> 'completed'::public.payment_attempt_status) OR ((verified_at IS NOT NULL) AND (verification_payload IS NOT NULL) AND (provider_ref IS NOT NULL)))),
    CONSTRAINT payment_attempts_amount_minor_check CHECK ((amount_minor > 0))
);

-- Name: payment_attempts_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.payment_attempts ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.payment_attempts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: payment_webhook_events; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.payment_webhook_events (
    id bigint NOT NULL,
    provider public.payment_provider NOT NULL,
    kind public.payment_event_kind NOT NULL,
    dedupe_key character varying(200) NOT NULL,
    payment_attempt_id bigint,
    payload jsonb NOT NULL,
    signature_valid boolean,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone,
    processing_error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: payment_webhook_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.payment_webhook_events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.payment_webhook_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: permissions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.permissions (
    id bigint NOT NULL,
    name character varying(255) NOT NULL,
    guard_name character varying(255) NOT NULL,
    created_at timestamp(0) with time zone,
    updated_at timestamp(0) with time zone
);

-- Name: permissions_id_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.permissions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: permissions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -

ALTER SEQUENCE public.permissions_id_seq OWNED BY public.permissions.id;

-- Name: personal_access_tokens; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.personal_access_tokens (
    id bigint NOT NULL,
    tokenable_type character varying(255) NOT NULL,
    tokenable_id bigint NOT NULL,
    name text NOT NULL,
    token character varying(64) NOT NULL,
    abilities text,
    last_used_at timestamp(0) with time zone,
    expires_at timestamp(0) with time zone,
    created_at timestamp(0) with time zone,
    updated_at timestamp(0) with time zone
);

-- Name: personal_access_tokens_id_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.personal_access_tokens_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: personal_access_tokens_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -

ALTER SEQUENCE public.personal_access_tokens_id_seq OWNED BY public.personal_access_tokens.id;

-- Name: preparation_tips; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.preparation_tips (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    key character varying(100) NOT NULL,
    source_id bigint,
    text character varying(600) NOT NULL,
    is_highlighted boolean DEFAULT false NOT NULL,
    placements text[] DEFAULT '{guide}'::text[] NOT NULL,
    status public.record_status DEFAULT 'draft'::public.record_status NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    created_by bigint,
    updated_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT preparation_tips_placements_check CHECK (((placements <@ ARRAY['guide'::text, 'pre_session'::text, 'report'::text]) AND (cardinality(placements) > 0)))
);

-- Name: preparation_tips_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.preparation_tips ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.preparation_tips_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: prices; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.prices (
    id bigint NOT NULL,
    product_id bigint NOT NULL,
    currency character(3) NOT NULL,
    amount_minor bigint NOT NULL,
    active_from timestamp with time zone NOT NULL,
    active_to timestamp with time zone,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT prices_amount_minor_check CHECK ((amount_minor > 0)),
    CONSTRAINT prices_check CHECK (((active_to IS NULL) OR (active_to > active_from)))
);

-- Name: prices_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.prices ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.prices_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: products; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.products (
    id bigint NOT NULL,
    code character varying(48) NOT NULL,
    name character varying(120) NOT NULL,
    description text,
    credit_type public.credit_type NOT NULL,
    credits_granted smallint NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_by bigint,
    updated_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT products_credits_granted_check CHECK ((credits_granted > 0))
);

-- Name: products_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.products ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.products_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: question_source_links_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.question_source_links ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.question_source_links_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: question_source_topics; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.question_source_topics (
    source_id bigint NOT NULL,
    topic_id bigint NOT NULL
);

-- Name: question_sources_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.question_sources ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.question_sources_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: real_interview_report_items; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.real_interview_report_items (
    id bigint NOT NULL,
    report_id bigint NOT NULL,
    question_id bigint,
    free_text character varying(500),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT real_interview_report_items_check CHECK (((question_id IS NOT NULL) OR (free_text IS NOT NULL)))
);

-- Name: real_interview_report_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.real_interview_report_items ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.real_interview_report_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: real_interview_reports; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.real_interview_reports (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    user_id bigint NOT NULL,
    application_profile_id bigint,
    interview_type_id bigint NOT NULL,
    university_id bigint,
    university_name character varying(200),
    interview_date date,
    outcome public.real_interview_outcome DEFAULT 'waiting'::public.real_interview_outcome NOT NULL,
    notes character varying(2000),
    moderation_status public.moderation_status DEFAULT 'pending'::public.moderation_status NOT NULL,
    moderated_by bigint,
    moderated_at timestamp with time zone,
    source_id bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT real_interview_reports_check CHECK (((moderation_status = 'pending'::public.moderation_status) OR ((moderated_by IS NOT NULL) AND (moderated_at IS NOT NULL))))
);

-- Name: real_interview_reports_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.real_interview_reports ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.real_interview_reports_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: reauth_grants; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.reauth_grants (
    token_hash character(64) NOT NULL,
    user_id bigint NOT NULL,
    method character varying(8) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT reauth_grants_method_check CHECK (((method)::text = ANY ((ARRAY['otp'::character varying, 'google'::character varying])::text[])))
);

-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.refresh_tokens (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    family_id character(26) NOT NULL,
    token_hash character(64) NOT NULL,
    device_name character varying(100),
    ip inet,
    user_agent text,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    audience character varying(16) DEFAULT 'student'::character varying NOT NULL,
    CONSTRAINT refresh_tokens_audience_check CHECK (((audience)::text = ANY ((ARRAY['student'::character varying, 'admin'::character varying])::text[])))
);

-- Name: refresh_tokens_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.refresh_tokens ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.refresh_tokens_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: refunds; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.refunds (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    order_id bigint NOT NULL,
    payment_attempt_id bigint NOT NULL,
    amount_minor bigint NOT NULL,
    currency character(3) NOT NULL,
    credits_reversed smallint DEFAULT 0 NOT NULL,
    reason text NOT NULL,
    provider_ref character varying(191),
    status public.refund_status DEFAULT 'requested'::public.refund_status NOT NULL,
    created_by bigint NOT NULL,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT refunds_amount_minor_check CHECK ((amount_minor > 0)),
    CONSTRAINT refunds_credits_reversed_check CHECK ((credits_reversed >= 0))
);

-- Name: refunds_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.refunds ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.refunds_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: role_has_permissions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.role_has_permissions (
    permission_id bigint NOT NULL,
    role_id bigint NOT NULL
);

-- Name: roles; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.roles (
    id bigint NOT NULL,
    name character varying(255) NOT NULL,
    guard_name character varying(255) NOT NULL,
    created_at timestamp(0) with time zone,
    updated_at timestamp(0) with time zone
);

-- Name: roles_id_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.roles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -

ALTER SEQUENCE public.roles_id_seq OWNED BY public.roles.id;

-- Name: signup_tokens; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.signup_tokens (
    token_hash character(64) NOT NULL,
    phone_e164 character varying(16),
    google_sub character varying(191),
    prefill jsonb DEFAULT '{}'::jsonb NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT signup_tokens_check CHECK (((phone_e164 IS NOT NULL) OR (google_sub IS NOT NULL)))
);

-- Name: social_accounts; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.social_accounts (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    provider character varying(32) NOT NULL,
    provider_user_id character varying(191) NOT NULL,
    email public.citext,
    linked_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT social_accounts_provider_check CHECK (((provider)::text = ANY ((ARRAY['google'::character varying, 'apple'::character varying])::text[])))
);

-- Name: social_accounts_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.social_accounts ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.social_accounts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: universities; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.universities (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    country_id bigint NOT NULL,
    name character varying(200) NOT NULL,
    slug character varying(200) NOT NULL,
    city character varying(100),
    website_url text,
    is_active boolean DEFAULT true NOT NULL,
    created_by bigint,
    updated_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

-- Name: universities_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.universities ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.universities_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: users; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.users (
    id bigint NOT NULL,
    public_id character(26) NOT NULL,
    type public.user_type NOT NULL,
    phone_e164 character varying(16),
    phone_verified_at timestamp with time zone,
    email public.citext,
    email_verified_at timestamp with time zone,
    password_hash text,
    first_name character varying(100) NOT NULL,
    last_name character varying(100) NOT NULL,
    country_id bigint,
    timezone character varying(64) DEFAULT 'UTC'::character varying NOT NULL,
    locale character varying(10) DEFAULT 'en'::character varying NOT NULL,
    status public.user_status DEFAULT 'pending'::public.user_status NOT NULL,
    mfa_secret_encrypted text,
    mfa_enabled_at timestamp with time zone,
    last_login_at timestamp with time zone,
    marketing_opt_in boolean DEFAULT false NOT NULL,
    terms_accepted_at timestamp with time zone NOT NULL,
    privacy_version character varying(16) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    mfa_last_timestep bigint,
    CONSTRAINT users_contact_required CHECK (((phone_e164 IS NOT NULL) OR (email IS NOT NULL))),
    CONSTRAINT users_mfa_only_staff CHECK (((type = 'staff'::public.user_type) OR (mfa_secret_encrypted IS NULL))),
    CONSTRAINT users_phone_e164_check CHECK (((phone_e164)::text ~ '^\+[1-9][0-9]{6,14}$'::text)),
    CONSTRAINT users_staff_need_email CHECK (((type <> 'staff'::public.user_type) OR (email IS NOT NULL))),
    CONSTRAINT users_students_have_no_password CHECK (((type <> 'student'::public.user_type) OR (password_hash IS NULL)))
);

-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.users ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: ai_usage_logs_default; Type: TABLE ATTACH; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_usage_logs ATTACH PARTITION public.ai_usage_logs_default DEFAULT;

-- Name: audit_logs_default; Type: TABLE ATTACH; Schema: public; Owner: -

ALTER TABLE ONLY public.audit_logs ATTACH PARTITION public.audit_logs_default DEFAULT;

-- Name: login_attempts_default; Type: TABLE ATTACH; Schema: public; Owner: -

ALTER TABLE ONLY public.login_attempts ATTACH PARTITION public.login_attempts_default DEFAULT;

-- Name: ai_usage_logs id; Type: DEFAULT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_usage_logs ALTER COLUMN id SET DEFAULT nextval('public.ai_usage_logs_id_seq'::regclass);

-- Name: audit_logs id; Type: DEFAULT; Schema: public; Owner: -

ALTER TABLE ONLY public.audit_logs ALTER COLUMN id SET DEFAULT nextval('public.audit_logs_id_seq'::regclass);

-- Name: login_attempts id; Type: DEFAULT; Schema: public; Owner: -

ALTER TABLE ONLY public.login_attempts ALTER COLUMN id SET DEFAULT nextval('public.login_attempts_id_seq'::regclass);

-- Name: migrations id; Type: DEFAULT; Schema: public; Owner: -

ALTER TABLE ONLY public.migrations ALTER COLUMN id SET DEFAULT nextval('public.migrations_id_seq'::regclass);

-- Name: permissions id; Type: DEFAULT; Schema: public; Owner: -

ALTER TABLE ONLY public.permissions ALTER COLUMN id SET DEFAULT nextval('public.permissions_id_seq'::regclass);

-- Name: personal_access_tokens id; Type: DEFAULT; Schema: public; Owner: -

ALTER TABLE ONLY public.personal_access_tokens ALTER COLUMN id SET DEFAULT nextval('public.personal_access_tokens_id_seq'::regclass);

-- Name: roles id; Type: DEFAULT; Schema: public; Owner: -

ALTER TABLE ONLY public.roles ALTER COLUMN id SET DEFAULT nextval('public.roles_id_seq'::regclass);

-- Name: ai_prompts ai_prompts_feature_version_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_prompts
    ADD CONSTRAINT ai_prompts_feature_version_key UNIQUE (feature, version);

-- Name: ai_prompts ai_prompts_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_prompts
    ADD CONSTRAINT ai_prompts_pkey PRIMARY KEY (id);

-- Name: ai_usage_logs ai_usage_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_usage_logs
    ADD CONSTRAINT ai_usage_logs_pkey PRIMARY KEY (id, created_at);

-- Name: ai_usage_logs_default ai_usage_logs_default_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_usage_logs_default
    ADD CONSTRAINT ai_usage_logs_default_pkey PRIMARY KEY (id, created_at);

-- Name: application_profiles application_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.application_profiles
    ADD CONSTRAINT application_profiles_pkey PRIMARY KEY (id);

-- Name: application_profiles application_profiles_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.application_profiles
    ADD CONSTRAINT application_profiles_public_id_key UNIQUE (public_id);

-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id, created_at);

-- Name: audit_logs_default audit_logs_default_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.audit_logs_default
    ADD CONSTRAINT audit_logs_default_pkey PRIMARY KEY (id, created_at);

-- Name: consents consents_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.consents
    ADD CONSTRAINT consents_pkey PRIMARY KEY (id);

-- Name: countries countries_iso2_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.countries
    ADD CONSTRAINT countries_iso2_key UNIQUE (iso2);

-- Name: countries countries_iso3_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.countries
    ADD CONSTRAINT countries_iso3_key UNIQUE (iso3);

-- Name: countries countries_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.countries
    ADD CONSTRAINT countries_pkey PRIMARY KEY (id);

-- Name: countries countries_slug_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.countries
    ADD CONSTRAINT countries_slug_key UNIQUE (slug);

-- Name: credit_balances credit_balances_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_balances
    ADD CONSTRAINT credit_balances_pkey PRIMARY KEY (user_id, credit_type);

-- Name: credit_ledger credit_ledger_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_idempotency_key_key UNIQUE (idempotency_key);

-- Name: credit_ledger credit_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_pkey PRIMARY KEY (id);

-- Name: credit_ledger credit_ledger_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_public_id_key UNIQUE (public_id);

-- Name: currencies currencies_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.currencies
    ADD CONSTRAINT currencies_pkey PRIMARY KEY (code);

-- Name: destination_settings destination_settings_country_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.destination_settings
    ADD CONSTRAINT destination_settings_country_id_key UNIQUE (country_id);

-- Name: destination_settings destination_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.destination_settings
    ADD CONSTRAINT destination_settings_pkey PRIMARY KEY (id);

-- Name: evaluation_reviews evaluation_reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.evaluation_reviews
    ADD CONSTRAINT evaluation_reviews_pkey PRIMARY KEY (id);

-- Name: evaluation_rubrics evaluation_rubrics_code_version_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.evaluation_rubrics
    ADD CONSTRAINT evaluation_rubrics_code_version_key UNIQUE (code, version);

-- Name: evaluation_rubrics evaluation_rubrics_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.evaluation_rubrics
    ADD CONSTRAINT evaluation_rubrics_pkey PRIMARY KEY (id);

-- Name: failed_jobs failed_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.failed_jobs
    ADD CONSTRAINT failed_jobs_pkey PRIMARY KEY (id);

-- Name: failed_jobs failed_jobs_uuid_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.failed_jobs
    ADD CONSTRAINT failed_jobs_uuid_key UNIQUE (uuid);

-- Name: feature_flags feature_flags_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.feature_flags
    ADD CONSTRAINT feature_flags_pkey PRIMARY KEY (key);

-- Name: free_demo_claims free_demo_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.free_demo_claims
    ADD CONSTRAINT free_demo_claims_pkey PRIMARY KEY (claim_hash);

-- Name: interview_answer_feedback interview_answer_feedback_evaluation_id_session_question_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answer_feedback
    ADD CONSTRAINT interview_answer_feedback_evaluation_id_session_question_id_key UNIQUE (evaluation_id, session_question_id);

-- Name: interview_answer_feedback interview_answer_feedback_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answer_feedback
    ADD CONSTRAINT interview_answer_feedback_pkey PRIMARY KEY (id);

-- Name: interview_answer_transcripts interview_answer_transcripts_answer_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answer_transcripts
    ADD CONSTRAINT interview_answer_transcripts_answer_id_key UNIQUE (answer_id);

-- Name: interview_answer_transcripts interview_answer_transcripts_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answer_transcripts
    ADD CONSTRAINT interview_answer_transcripts_pkey PRIMARY KEY (id);

-- Name: interview_answers interview_answers_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answers
    ADD CONSTRAINT interview_answers_pkey PRIMARY KEY (id);

-- Name: interview_answers interview_answers_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answers
    ADD CONSTRAINT interview_answers_public_id_key UNIQUE (public_id);

-- Name: interview_answers interview_answers_session_question_id_attempt_no_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answers
    ADD CONSTRAINT interview_answers_session_question_id_attempt_no_key UNIQUE (session_question_id, attempt_no);

-- Name: interview_evaluations interview_evaluations_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_evaluations
    ADD CONSTRAINT interview_evaluations_pkey PRIMARY KEY (id);

-- Name: interview_evaluations interview_evaluations_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_evaluations
    ADD CONSTRAINT interview_evaluations_public_id_key UNIQUE (public_id);

-- Name: interview_question_types interview_question_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_question_types
    ADD CONSTRAINT interview_question_types_pkey PRIMARY KEY (question_id, interview_type_id);

-- Name: interview_question_versions interview_question_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_question_versions
    ADD CONSTRAINT interview_question_versions_pkey PRIMARY KEY (id);

-- Name: interview_question_versions interview_question_versions_question_id_version_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_question_versions
    ADD CONSTRAINT interview_question_versions_question_id_version_key UNIQUE (question_id, version);

-- Name: interview_questions interview_questions_key_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_questions
    ADD CONSTRAINT interview_questions_key_key UNIQUE (key);

-- Name: interview_questions interview_questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_questions
    ADD CONSTRAINT interview_questions_pkey PRIMARY KEY (id);

-- Name: interview_questions interview_questions_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_questions
    ADD CONSTRAINT interview_questions_public_id_key UNIQUE (public_id);

-- Name: interview_session_questions interview_session_questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_session_questions
    ADD CONSTRAINT interview_session_questions_pkey PRIMARY KEY (id);

-- Name: interview_session_questions interview_session_questions_session_id_position_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_session_questions
    ADD CONSTRAINT interview_session_questions_session_id_position_key UNIQUE (session_id, "position");

-- Name: interview_sessions interview_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_sessions
    ADD CONSTRAINT interview_sessions_pkey PRIMARY KEY (id);

-- Name: interview_sessions interview_sessions_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_sessions
    ADD CONSTRAINT interview_sessions_public_id_key UNIQUE (public_id);

-- Name: interview_template_slots interview_template_slots_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_template_slots
    ADD CONSTRAINT interview_template_slots_pkey PRIMARY KEY (id);

-- Name: interview_template_slots interview_template_slots_template_id_position_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_template_slots
    ADD CONSTRAINT interview_template_slots_template_id_position_key UNIQUE (template_id, "position");

-- Name: interview_templates interview_templates_key_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_templates
    ADD CONSTRAINT interview_templates_key_key UNIQUE (key);

-- Name: interview_templates interview_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_templates
    ADD CONSTRAINT interview_templates_pkey PRIMARY KEY (id);

-- Name: interview_templates interview_templates_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_templates
    ADD CONSTRAINT interview_templates_public_id_key UNIQUE (public_id);

-- Name: interview_topics interview_topics_code_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_topics
    ADD CONSTRAINT interview_topics_code_key UNIQUE (code);

-- Name: interview_topics interview_topics_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_topics
    ADD CONSTRAINT interview_topics_pkey PRIMARY KEY (id);

-- Name: interview_types interview_types_code_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_types
    ADD CONSTRAINT interview_types_code_key UNIQUE (code);

-- Name: interview_types interview_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_types
    ADD CONSTRAINT interview_types_pkey PRIMARY KEY (id);

-- Name: login_attempts login_attempts_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.login_attempts
    ADD CONSTRAINT login_attempts_pkey PRIMARY KEY (id, created_at);

-- Name: login_attempts_default login_attempts_default_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.login_attempts_default
    ADD CONSTRAINT login_attempts_default_pkey PRIMARY KEY (id, created_at);

-- Name: mfa_challenges mfa_challenges_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.mfa_challenges
    ADD CONSTRAINT mfa_challenges_pkey PRIMARY KEY (token_hash);

-- Name: migrations migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.migrations
    ADD CONSTRAINT migrations_pkey PRIMARY KEY (id);

-- Name: model_has_permissions model_has_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.model_has_permissions
    ADD CONSTRAINT model_has_permissions_pkey PRIMARY KEY (permission_id, model_id, model_type);

-- Name: model_has_roles model_has_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.model_has_roles
    ADD CONSTRAINT model_has_roles_pkey PRIMARY KEY (role_id, model_id, model_type);

-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);

-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);

-- Name: orders orders_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_public_id_key UNIQUE (public_id);

-- Name: orders orders_user_id_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_user_id_idempotency_key_key UNIQUE (user_id, idempotency_key);

-- Name: otp_challenges otp_challenges_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.otp_challenges
    ADD CONSTRAINT otp_challenges_pkey PRIMARY KEY (id);

-- Name: otp_challenges otp_challenges_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.otp_challenges
    ADD CONSTRAINT otp_challenges_public_id_key UNIQUE (public_id);

-- Name: password_reset_tokens password_reset_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_pkey PRIMARY KEY (email);

-- Name: payment_attempts payment_attempts_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payment_attempts
    ADD CONSTRAINT payment_attempts_pkey PRIMARY KEY (id);

-- Name: payment_attempts payment_attempts_provider_provider_ref_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payment_attempts
    ADD CONSTRAINT payment_attempts_provider_provider_ref_key UNIQUE (provider, provider_ref);

-- Name: payment_attempts payment_attempts_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payment_attempts
    ADD CONSTRAINT payment_attempts_public_id_key UNIQUE (public_id);

-- Name: payment_webhook_events payment_webhook_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payment_webhook_events
    ADD CONSTRAINT payment_webhook_events_pkey PRIMARY KEY (id);

-- Name: payment_webhook_events payment_webhook_events_provider_dedupe_key_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payment_webhook_events
    ADD CONSTRAINT payment_webhook_events_provider_dedupe_key_key UNIQUE (provider, dedupe_key);

-- Name: permissions permissions_name_guard_name_unique; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_name_guard_name_unique UNIQUE (name, guard_name);

-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (id);

-- Name: personal_access_tokens personal_access_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.personal_access_tokens
    ADD CONSTRAINT personal_access_tokens_pkey PRIMARY KEY (id);

-- Name: personal_access_tokens personal_access_tokens_token_unique; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.personal_access_tokens
    ADD CONSTRAINT personal_access_tokens_token_unique UNIQUE (token);

-- Name: preparation_tips preparation_tips_key_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.preparation_tips
    ADD CONSTRAINT preparation_tips_key_key UNIQUE (key);

-- Name: preparation_tips preparation_tips_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.preparation_tips
    ADD CONSTRAINT preparation_tips_pkey PRIMARY KEY (id);

-- Name: preparation_tips preparation_tips_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.preparation_tips
    ADD CONSTRAINT preparation_tips_public_id_key UNIQUE (public_id);

-- Name: prices prices_no_overlap; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.prices
    ADD CONSTRAINT prices_no_overlap EXCLUDE USING gist (product_id WITH =, currency WITH =, tstzrange(active_from, active_to, '[)'::text) WITH &&);

-- Name: prices prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.prices
    ADD CONSTRAINT prices_pkey PRIMARY KEY (id);

-- Name: products products_code_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_code_key UNIQUE (code);

-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);

-- Name: question_source_interview_types question_source_interview_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_interview_types
    ADD CONSTRAINT question_source_interview_types_pkey PRIMARY KEY (source_id, interview_type_id);

-- Name: question_source_links question_source_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_links
    ADD CONSTRAINT question_source_links_pkey PRIMARY KEY (id);

-- Name: question_source_links question_source_links_question_id_source_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_links
    ADD CONSTRAINT question_source_links_question_id_source_id_key UNIQUE (question_id, source_id);

-- Name: question_source_topics question_source_topics_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_topics
    ADD CONSTRAINT question_source_topics_pkey PRIMARY KEY (source_id, topic_id);

-- Name: question_sources question_sources_key_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_sources
    ADD CONSTRAINT question_sources_key_key UNIQUE (key);

-- Name: question_sources question_sources_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_sources
    ADD CONSTRAINT question_sources_pkey PRIMARY KEY (id);

-- Name: question_sources question_sources_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_sources
    ADD CONSTRAINT question_sources_public_id_key UNIQUE (public_id);

-- Name: real_interview_report_items real_interview_report_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_report_items
    ADD CONSTRAINT real_interview_report_items_pkey PRIMARY KEY (id);

-- Name: real_interview_reports real_interview_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_reports
    ADD CONSTRAINT real_interview_reports_pkey PRIMARY KEY (id);

-- Name: real_interview_reports real_interview_reports_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_reports
    ADD CONSTRAINT real_interview_reports_public_id_key UNIQUE (public_id);

-- Name: reauth_grants reauth_grants_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.reauth_grants
    ADD CONSTRAINT reauth_grants_pkey PRIMARY KEY (token_hash);

-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id);

-- Name: refresh_tokens refresh_tokens_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_token_hash_key UNIQUE (token_hash);

-- Name: refunds refunds_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_pkey PRIMARY KEY (id);

-- Name: refunds refunds_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_public_id_key UNIQUE (public_id);

-- Name: role_has_permissions role_has_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.role_has_permissions
    ADD CONSTRAINT role_has_permissions_pkey PRIMARY KEY (permission_id, role_id);

-- Name: roles roles_name_guard_name_unique; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_name_guard_name_unique UNIQUE (name, guard_name);

-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);

-- Name: signup_tokens signup_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.signup_tokens
    ADD CONSTRAINT signup_tokens_pkey PRIMARY KEY (token_hash);

-- Name: social_accounts social_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.social_accounts
    ADD CONSTRAINT social_accounts_pkey PRIMARY KEY (id);

-- Name: social_accounts social_accounts_provider_provider_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.social_accounts
    ADD CONSTRAINT social_accounts_provider_provider_user_id_key UNIQUE (provider, provider_user_id);

-- Name: universities universities_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.universities
    ADD CONSTRAINT universities_pkey PRIMARY KEY (id);

-- Name: universities universities_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.universities
    ADD CONSTRAINT universities_public_id_key UNIQUE (public_id);

-- Name: universities universities_slug_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.universities
    ADD CONSTRAINT universities_slug_key UNIQUE (slug);

-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

-- Name: users users_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_public_id_key UNIQUE (public_id);

-- Name: ai_prompts_one_active; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX ai_prompts_one_active ON public.ai_prompts USING btree (feature) WHERE is_active;

-- Name: application_profiles_user; Type: INDEX; Schema: public; Owner: -

CREATE INDEX application_profiles_user ON public.application_profiles USING btree (user_id) WHERE (deleted_at IS NULL);

-- Name: audit_logs_subject; Type: INDEX; Schema: public; Owner: -

CREATE INDEX audit_logs_subject ON ONLY public.audit_logs USING btree (subject_type, subject_id);

-- Name: audit_logs_default_subject_type_subject_id_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX audit_logs_default_subject_type_subject_id_idx ON public.audit_logs_default USING btree (subject_type, subject_id);

-- Name: consents_user_type; Type: INDEX; Schema: public; Owner: -

CREATE INDEX consents_user_type ON public.consents USING btree (user_id, type, created_at DESC);

-- Name: credit_ledger_expiring; Type: INDEX; Schema: public; Owner: -

CREATE INDEX credit_ledger_expiring ON public.credit_ledger USING btree (expires_at) WHERE ((delta > 0) AND (expires_at IS NOT NULL));

-- Name: credit_ledger_lot; Type: INDEX; Schema: public; Owner: -

CREATE INDEX credit_ledger_lot ON public.credit_ledger USING btree (lot_id) WHERE (lot_id IS NOT NULL);

-- Name: credit_ledger_one_free_demo; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX credit_ledger_one_free_demo ON public.credit_ledger USING btree (user_id) WHERE (reason = 'free_demo'::public.credit_reason);

-- Name: credit_ledger_one_refund_per_session; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX credit_ledger_one_refund_per_session ON public.credit_ledger USING btree (session_id) WHERE (reason = 'session_refund'::public.credit_reason);

-- Name: credit_ledger_one_start_per_session; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX credit_ledger_one_start_per_session ON public.credit_ledger USING btree (session_id) WHERE (reason = 'session_start'::public.credit_reason);

-- Name: credit_ledger_user; Type: INDEX; Schema: public; Owner: -

CREATE INDEX credit_ledger_user ON public.credit_ledger USING btree (user_id, created_at DESC);

-- Name: evaluation_rubrics_one_active; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX evaluation_rubrics_one_active ON public.evaluation_rubrics USING btree (code) WHERE is_active;

-- Name: interview_answers_one_submitted; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX interview_answers_one_submitted ON public.interview_answers USING btree (session_question_id) WHERE is_submitted;

-- Name: interview_answers_retention; Type: INDEX; Schema: public; Owner: -

CREATE INDEX interview_answers_retention ON public.interview_answers USING btree (recording_expires_at) WHERE (recording_status = 'uploaded'::public.recording_status);

-- Name: interview_evaluations_one_current; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX interview_evaluations_one_current ON public.interview_evaluations USING btree (session_id) WHERE is_current;

-- Name: interview_questions_selectable; Type: INDEX; Schema: public; Owner: -

CREATE INDEX interview_questions_selectable ON public.interview_questions USING btree (topic_id, status) WHERE (deleted_at IS NULL);

-- Name: interview_session_questions_question; Type: INDEX; Schema: public; Owner: -

CREATE INDEX interview_session_questions_question ON public.interview_session_questions USING btree (question_id) WHERE (question_id IS NOT NULL);

-- Name: interview_sessions_one_active; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX interview_sessions_one_active ON public.interview_sessions USING btree (user_id) WHERE ((status = ANY (ARRAY['scheduled'::public.interview_status, 'in_progress'::public.interview_status])) AND (deleted_at IS NULL));

-- Name: interview_sessions_user_recent; Type: INDEX; Schema: public; Owner: -

CREATE INDEX interview_sessions_user_recent ON public.interview_sessions USING btree (user_id, created_at DESC) WHERE (deleted_at IS NULL);

-- Name: model_has_permissions_model_id_model_type_index; Type: INDEX; Schema: public; Owner: -

CREATE INDEX model_has_permissions_model_id_model_type_index ON public.model_has_permissions USING btree (model_id, model_type);

-- Name: model_has_roles_model_id_model_type_index; Type: INDEX; Schema: public; Owner: -

CREATE INDEX model_has_roles_model_id_model_type_index ON public.model_has_roles USING btree (model_id, model_type);

-- Name: orders_user_recent; Type: INDEX; Schema: public; Owner: -

CREATE INDEX orders_user_recent ON public.orders USING btree (user_id, created_at DESC);

-- Name: otp_challenges_phone_recent; Type: INDEX; Schema: public; Owner: -

CREATE INDEX otp_challenges_phone_recent ON public.otp_challenges USING btree (phone_e164, created_at DESC);

-- Name: payment_attempts_one_completed_per_order; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX payment_attempts_one_completed_per_order ON public.payment_attempts USING btree (order_id) WHERE (status = 'completed'::public.payment_attempt_status);

-- Name: payment_attempts_reconcile; Type: INDEX; Schema: public; Owner: -

CREATE INDEX payment_attempts_reconcile ON public.payment_attempts USING btree (created_at) WHERE (status = ANY (ARRAY['initiated'::public.payment_attempt_status, 'pending'::public.payment_attempt_status]));

-- Name: personal_access_tokens_expires_at_index; Type: INDEX; Schema: public; Owner: -

CREATE INDEX personal_access_tokens_expires_at_index ON public.personal_access_tokens USING btree (expires_at);

-- Name: personal_access_tokens_tokenable_type_tokenable_id_index; Type: INDEX; Schema: public; Owner: -

CREATE INDEX personal_access_tokens_tokenable_type_tokenable_id_index ON public.personal_access_tokens USING btree (tokenable_type, tokenable_id);

-- Name: question_source_links_source; Type: INDEX; Schema: public; Owner: -

CREATE INDEX question_source_links_source ON public.question_source_links USING btree (source_id);

-- Name: reauth_grants_user; Type: INDEX; Schema: public; Owner: -

CREATE INDEX reauth_grants_user ON public.reauth_grants USING btree (user_id, expires_at);

-- Name: refresh_tokens_user; Type: INDEX; Schema: public; Owner: -

CREATE INDEX refresh_tokens_user ON public.refresh_tokens USING btree (user_id) WHERE (revoked_at IS NULL);

-- Name: users_email_uniq; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX users_email_uniq ON public.users USING btree (email) WHERE ((email IS NOT NULL) AND (deleted_at IS NULL));

-- Name: users_phone_uniq; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX users_phone_uniq ON public.users USING btree (phone_e164) WHERE ((phone_e164 IS NOT NULL) AND (deleted_at IS NULL));

-- Name: ai_usage_logs_default_pkey; Type: INDEX ATTACH; Schema: public; Owner: -

ALTER INDEX public.ai_usage_logs_pkey ATTACH PARTITION public.ai_usage_logs_default_pkey;

-- Name: audit_logs_default_pkey; Type: INDEX ATTACH; Schema: public; Owner: -

ALTER INDEX public.audit_logs_pkey ATTACH PARTITION public.audit_logs_default_pkey;

-- Name: audit_logs_default_subject_type_subject_id_idx; Type: INDEX ATTACH; Schema: public; Owner: -

ALTER INDEX public.audit_logs_subject ATTACH PARTITION public.audit_logs_default_subject_type_subject_id_idx;

-- Name: login_attempts_default_pkey; Type: INDEX ATTACH; Schema: public; Owner: -

ALTER INDEX public.login_attempts_pkey ATTACH PARTITION public.login_attempts_default_pkey;

-- Name: application_profiles application_profiles_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER application_profiles_updated_at BEFORE UPDATE ON public.application_profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: audit_logs_default audit_logs_append_only; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_logs_append_only BEFORE DELETE OR UPDATE ON public.audit_logs_default FOR EACH ROW EXECUTE FUNCTION public.forbid_update_delete();

-- Name: consents consents_append_only; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER consents_append_only BEFORE DELETE OR UPDATE ON public.consents FOR EACH ROW EXECUTE FUNCTION public.forbid_update_delete();

-- Name: credit_ledger credit_ledger_append_only; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER credit_ledger_append_only BEFORE DELETE OR UPDATE ON public.credit_ledger FOR EACH ROW EXECUTE FUNCTION public.forbid_update_delete();

-- Name: credit_ledger credit_ledger_balance; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER credit_ledger_balance AFTER INSERT ON public.credit_ledger FOR EACH ROW EXECUTE FUNCTION public.credit_ledger_apply_balance();

-- Name: credit_ledger credit_ledger_draw; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER credit_ledger_draw BEFORE INSERT ON public.credit_ledger FOR EACH ROW EXECUTE FUNCTION public.credit_ledger_check_draw();

-- Name: credit_ledger credit_ledger_session_type; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER credit_ledger_session_type BEFORE INSERT ON public.credit_ledger FOR EACH ROW EXECUTE FUNCTION public.credit_ledger_check_session_type();

-- Name: interview_answers interview_answers_attempts; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER interview_answers_attempts BEFORE INSERT OR UPDATE OF attempt_no, session_question_id ON public.interview_answers FOR EACH ROW EXECUTE FUNCTION public.enforce_answer_attempts();

-- Name: interview_answers interview_answers_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER interview_answers_updated_at BEFORE UPDATE ON public.interview_answers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: interview_question_types interview_question_types_contexts; Type: TRIGGER; Schema: public; Owner: -

CREATE CONSTRAINT TRIGGER interview_question_types_contexts AFTER INSERT ON public.interview_question_types DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_question_contexts();

-- Name: interview_question_versions interview_question_versions_immutable; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER interview_question_versions_immutable BEFORE DELETE OR UPDATE ON public.interview_question_versions FOR EACH ROW EXECUTE FUNCTION public.forbid_update_delete();

-- Name: interview_questions interview_questions_contexts; Type: TRIGGER; Schema: public; Owner: -

CREATE CONSTRAINT TRIGGER interview_questions_contexts AFTER INSERT OR UPDATE OF status ON public.interview_questions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_question_contexts();

-- Name: interview_questions interview_questions_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER interview_questions_updated_at BEFORE UPDATE ON public.interview_questions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: interview_sessions interview_sessions_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER interview_sessions_updated_at BEFORE UPDATE ON public.interview_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: interview_templates interview_templates_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER interview_templates_updated_at BEFORE UPDATE ON public.interview_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: orders orders_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: payment_attempts payment_attempts_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER payment_attempts_updated_at BEFORE UPDATE ON public.payment_attempts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: question_sources question_sources_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER question_sources_updated_at BEFORE UPDATE ON public.question_sources FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: universities universities_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER universities_updated_at BEFORE UPDATE ON public.universities FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: users users_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: ai_prompts ai_prompts_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_prompts
    ADD CONSTRAINT ai_prompts_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: application_profiles application_profiles_currency_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.application_profiles
    ADD CONSTRAINT application_profiles_currency_fkey FOREIGN KEY (currency) REFERENCES public.currencies(code);

-- Name: application_profiles application_profiles_university_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.application_profiles
    ADD CONSTRAINT application_profiles_university_id_fkey FOREIGN KEY (university_id) REFERENCES public.universities(id);

-- Name: application_profiles application_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.application_profiles
    ADD CONSTRAINT application_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: consents consents_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.consents
    ADD CONSTRAINT consents_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: countries countries_default_currency_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.countries
    ADD CONSTRAINT countries_default_currency_fkey FOREIGN KEY (default_currency) REFERENCES public.currencies(code);

-- Name: credit_balances credit_balances_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_balances
    ADD CONSTRAINT credit_balances_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: credit_ledger credit_ledger_adjusted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_adjusted_by_fkey FOREIGN KEY (adjusted_by) REFERENCES public.users(id);

-- Name: credit_ledger credit_ledger_lot_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_lot_id_fkey FOREIGN KEY (lot_id) REFERENCES public.credit_ledger(id);

-- Name: credit_ledger credit_ledger_order_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_order_item_id_fkey FOREIGN KEY (order_item_id) REFERENCES public.order_items(id);

-- Name: credit_ledger credit_ledger_refund_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_refund_id_fkey FOREIGN KEY (refund_id) REFERENCES public.refunds(id);

-- Name: credit_ledger credit_ledger_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.interview_sessions(id);

-- Name: credit_ledger credit_ledger_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: destination_settings destination_settings_country_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.destination_settings
    ADD CONSTRAINT destination_settings_country_id_fkey FOREIGN KEY (country_id) REFERENCES public.countries(id);

-- Name: evaluation_reviews evaluation_reviews_evaluation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.evaluation_reviews
    ADD CONSTRAINT evaluation_reviews_evaluation_id_fkey FOREIGN KEY (evaluation_id) REFERENCES public.interview_evaluations(id);

-- Name: evaluation_reviews evaluation_reviews_reviewer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.evaluation_reviews
    ADD CONSTRAINT evaluation_reviews_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES public.users(id);

-- Name: evaluation_rubrics evaluation_rubrics_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.evaluation_rubrics
    ADD CONSTRAINT evaluation_rubrics_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: free_demo_claims free_demo_claims_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.free_demo_claims
    ADD CONSTRAINT free_demo_claims_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: interview_answer_feedback interview_answer_feedback_evaluation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answer_feedback
    ADD CONSTRAINT interview_answer_feedback_evaluation_id_fkey FOREIGN KEY (evaluation_id) REFERENCES public.interview_evaluations(id) ON DELETE CASCADE;

-- Name: interview_answer_feedback interview_answer_feedback_session_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answer_feedback
    ADD CONSTRAINT interview_answer_feedback_session_question_id_fkey FOREIGN KEY (session_question_id) REFERENCES public.interview_session_questions(id) ON DELETE CASCADE;

-- Name: interview_answer_transcripts interview_answer_transcripts_answer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answer_transcripts
    ADD CONSTRAINT interview_answer_transcripts_answer_id_fkey FOREIGN KEY (answer_id) REFERENCES public.interview_answers(id) ON DELETE CASCADE;

-- Name: interview_answers interview_answers_session_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_answers
    ADD CONSTRAINT interview_answers_session_question_id_fkey FOREIGN KEY (session_question_id) REFERENCES public.interview_session_questions(id) ON DELETE CASCADE;

-- Name: interview_evaluations interview_evaluations_rubric_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_evaluations
    ADD CONSTRAINT interview_evaluations_rubric_id_fkey FOREIGN KEY (rubric_id) REFERENCES public.evaluation_rubrics(id);

-- Name: interview_evaluations interview_evaluations_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_evaluations
    ADD CONSTRAINT interview_evaluations_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.interview_sessions(id) ON DELETE CASCADE;

-- Name: interview_question_types interview_question_types_interview_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_question_types
    ADD CONSTRAINT interview_question_types_interview_type_id_fkey FOREIGN KEY (interview_type_id) REFERENCES public.interview_types(id);

-- Name: interview_question_types interview_question_types_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_question_types
    ADD CONSTRAINT interview_question_types_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.interview_questions(id) ON DELETE CASCADE;

-- Name: interview_question_versions interview_question_versions_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_question_versions
    ADD CONSTRAINT interview_question_versions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: interview_question_versions interview_question_versions_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_question_versions
    ADD CONSTRAINT interview_question_versions_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.interview_questions(id);

-- Name: interview_questions interview_questions_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_questions
    ADD CONSTRAINT interview_questions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: interview_questions interview_questions_current_version_fk; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_questions
    ADD CONSTRAINT interview_questions_current_version_fk FOREIGN KEY (current_version_id) REFERENCES public.interview_question_versions(id) DEFERRABLE INITIALLY DEFERRED;

-- Name: interview_questions interview_questions_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_questions
    ADD CONSTRAINT interview_questions_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES public.users(id);

-- Name: interview_questions interview_questions_topic_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_questions
    ADD CONSTRAINT interview_questions_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES public.interview_topics(id);

-- Name: interview_questions interview_questions_university_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_questions
    ADD CONSTRAINT interview_questions_university_id_fkey FOREIGN KEY (university_id) REFERENCES public.universities(id);

-- Name: interview_questions interview_questions_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_questions
    ADD CONSTRAINT interview_questions_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);

-- Name: interview_session_questions interview_session_questions_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_session_questions
    ADD CONSTRAINT interview_session_questions_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.interview_session_questions(id);

-- Name: interview_session_questions interview_session_questions_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_session_questions
    ADD CONSTRAINT interview_session_questions_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.interview_questions(id);

-- Name: interview_session_questions interview_session_questions_question_version_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_session_questions
    ADD CONSTRAINT interview_session_questions_question_version_id_fkey FOREIGN KEY (question_version_id) REFERENCES public.interview_question_versions(id);

-- Name: interview_session_questions interview_session_questions_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_session_questions
    ADD CONSTRAINT interview_session_questions_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.interview_sessions(id) ON DELETE CASCADE;

-- Name: interview_session_questions interview_session_questions_topic_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_session_questions
    ADD CONSTRAINT interview_session_questions_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES public.interview_topics(id);

-- Name: interview_sessions interview_sessions_application_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_sessions
    ADD CONSTRAINT interview_sessions_application_profile_id_fkey FOREIGN KEY (application_profile_id) REFERENCES public.application_profiles(id);

-- Name: interview_sessions interview_sessions_interview_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_sessions
    ADD CONSTRAINT interview_sessions_interview_type_id_fkey FOREIGN KEY (interview_type_id) REFERENCES public.interview_types(id);

-- Name: interview_sessions interview_sessions_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_sessions
    ADD CONSTRAINT interview_sessions_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.interview_templates(id);

-- Name: interview_sessions interview_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_sessions
    ADD CONSTRAINT interview_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: interview_template_slots interview_template_slots_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_template_slots
    ADD CONSTRAINT interview_template_slots_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.interview_templates(id) ON DELETE CASCADE;

-- Name: interview_template_slots interview_template_slots_topic_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_template_slots
    ADD CONSTRAINT interview_template_slots_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES public.interview_topics(id);

-- Name: interview_templates interview_templates_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_templates
    ADD CONSTRAINT interview_templates_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: interview_templates interview_templates_interview_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_templates
    ADD CONSTRAINT interview_templates_interview_type_id_fkey FOREIGN KEY (interview_type_id) REFERENCES public.interview_types(id);

-- Name: interview_templates interview_templates_university_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_templates
    ADD CONSTRAINT interview_templates_university_id_fkey FOREIGN KEY (university_id) REFERENCES public.universities(id);

-- Name: interview_templates interview_templates_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_templates
    ADD CONSTRAINT interview_templates_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);

-- Name: interview_templates interview_templates_verified_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_templates
    ADD CONSTRAINT interview_templates_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES public.users(id);

-- Name: interview_topics interview_topics_country_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_topics
    ADD CONSTRAINT interview_topics_country_id_fkey FOREIGN KEY (country_id) REFERENCES public.countries(id);

-- Name: interview_types interview_types_country_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.interview_types
    ADD CONSTRAINT interview_types_country_id_fkey FOREIGN KEY (country_id) REFERENCES public.countries(id);

-- Name: mfa_challenges mfa_challenges_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.mfa_challenges
    ADD CONSTRAINT mfa_challenges_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: model_has_permissions model_has_permissions_permission_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.model_has_permissions
    ADD CONSTRAINT model_has_permissions_permission_id_foreign FOREIGN KEY (permission_id) REFERENCES public.permissions(id) ON DELETE CASCADE;

-- Name: model_has_roles model_has_roles_role_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.model_has_roles
    ADD CONSTRAINT model_has_roles_role_id_foreign FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;

-- Name: order_items order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

-- Name: order_items order_items_price_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_price_id_fkey FOREIGN KEY (price_id) REFERENCES public.prices(id);

-- Name: order_items order_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);

-- Name: orders orders_currency_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_currency_fkey FOREIGN KEY (currency) REFERENCES public.currencies(code);

-- Name: orders orders_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: otp_challenges otp_challenges_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.otp_challenges
    ADD CONSTRAINT otp_challenges_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: payment_attempts payment_attempts_currency_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payment_attempts
    ADD CONSTRAINT payment_attempts_currency_fkey FOREIGN KEY (currency) REFERENCES public.currencies(code);

-- Name: payment_attempts payment_attempts_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payment_attempts
    ADD CONSTRAINT payment_attempts_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id);

-- Name: payment_webhook_events payment_webhook_events_payment_attempt_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payment_webhook_events
    ADD CONSTRAINT payment_webhook_events_payment_attempt_id_fkey FOREIGN KEY (payment_attempt_id) REFERENCES public.payment_attempts(id);

-- Name: preparation_tips preparation_tips_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.preparation_tips
    ADD CONSTRAINT preparation_tips_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: preparation_tips preparation_tips_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.preparation_tips
    ADD CONSTRAINT preparation_tips_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.question_sources(id);

-- Name: preparation_tips preparation_tips_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.preparation_tips
    ADD CONSTRAINT preparation_tips_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);

-- Name: prices prices_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.prices
    ADD CONSTRAINT prices_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: prices prices_currency_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.prices
    ADD CONSTRAINT prices_currency_fkey FOREIGN KEY (currency) REFERENCES public.currencies(code);

-- Name: prices prices_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.prices
    ADD CONSTRAINT prices_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);

-- Name: products products_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: products products_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);

-- Name: question_source_interview_types question_source_interview_types_interview_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_interview_types
    ADD CONSTRAINT question_source_interview_types_interview_type_id_fkey FOREIGN KEY (interview_type_id) REFERENCES public.interview_types(id);

-- Name: question_source_interview_types question_source_interview_types_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_interview_types
    ADD CONSTRAINT question_source_interview_types_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.question_sources(id) ON DELETE CASCADE;

-- Name: question_source_links question_source_links_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_links
    ADD CONSTRAINT question_source_links_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: question_source_links question_source_links_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_links
    ADD CONSTRAINT question_source_links_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.interview_questions(id);

-- Name: question_source_links question_source_links_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_links
    ADD CONSTRAINT question_source_links_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.question_sources(id);

-- Name: question_source_topics question_source_topics_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_topics
    ADD CONSTRAINT question_source_topics_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.question_sources(id) ON DELETE CASCADE;

-- Name: question_source_topics question_source_topics_topic_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_source_topics
    ADD CONSTRAINT question_source_topics_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES public.interview_topics(id);

-- Name: question_sources question_sources_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_sources
    ADD CONSTRAINT question_sources_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: question_sources question_sources_submitted_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_sources
    ADD CONSTRAINT question_sources_submitted_by_user_id_fkey FOREIGN KEY (submitted_by_user_id) REFERENCES public.users(id);

-- Name: question_sources question_sources_university_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_sources
    ADD CONSTRAINT question_sources_university_id_fkey FOREIGN KEY (university_id) REFERENCES public.universities(id);

-- Name: question_sources question_sources_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_sources
    ADD CONSTRAINT question_sources_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);

-- Name: question_sources question_sources_verified_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_sources
    ADD CONSTRAINT question_sources_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES public.users(id);

-- Name: real_interview_report_items real_interview_report_items_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_report_items
    ADD CONSTRAINT real_interview_report_items_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.interview_questions(id);

-- Name: real_interview_report_items real_interview_report_items_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_report_items
    ADD CONSTRAINT real_interview_report_items_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.real_interview_reports(id) ON DELETE CASCADE;

-- Name: real_interview_reports real_interview_reports_application_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_reports
    ADD CONSTRAINT real_interview_reports_application_profile_id_fkey FOREIGN KEY (application_profile_id) REFERENCES public.application_profiles(id);

-- Name: real_interview_reports real_interview_reports_interview_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_reports
    ADD CONSTRAINT real_interview_reports_interview_type_id_fkey FOREIGN KEY (interview_type_id) REFERENCES public.interview_types(id);

-- Name: real_interview_reports real_interview_reports_moderated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_reports
    ADD CONSTRAINT real_interview_reports_moderated_by_fkey FOREIGN KEY (moderated_by) REFERENCES public.users(id);

-- Name: real_interview_reports real_interview_reports_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_reports
    ADD CONSTRAINT real_interview_reports_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.question_sources(id);

-- Name: real_interview_reports real_interview_reports_university_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_reports
    ADD CONSTRAINT real_interview_reports_university_id_fkey FOREIGN KEY (university_id) REFERENCES public.universities(id);

-- Name: real_interview_reports real_interview_reports_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.real_interview_reports
    ADD CONSTRAINT real_interview_reports_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: reauth_grants reauth_grants_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.reauth_grants
    ADD CONSTRAINT reauth_grants_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: refresh_tokens refresh_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: refunds refunds_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: refunds refunds_currency_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_currency_fkey FOREIGN KEY (currency) REFERENCES public.currencies(code);

-- Name: refunds refunds_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id);

-- Name: refunds refunds_payment_attempt_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_payment_attempt_id_fkey FOREIGN KEY (payment_attempt_id) REFERENCES public.payment_attempts(id);

-- Name: role_has_permissions role_has_permissions_permission_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.role_has_permissions
    ADD CONSTRAINT role_has_permissions_permission_id_foreign FOREIGN KEY (permission_id) REFERENCES public.permissions(id) ON DELETE CASCADE;

-- Name: role_has_permissions role_has_permissions_role_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.role_has_permissions
    ADD CONSTRAINT role_has_permissions_role_id_foreign FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;

-- Name: social_accounts social_accounts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.social_accounts
    ADD CONSTRAINT social_accounts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Name: universities universities_country_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.universities
    ADD CONSTRAINT universities_country_id_fkey FOREIGN KEY (country_id) REFERENCES public.countries(id);

-- Name: universities universities_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.universities
    ADD CONSTRAINT universities_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

-- Name: universities universities_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.universities
    ADD CONSTRAINT universities_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);

-- Name: users users_country_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_country_id_fkey FOREIGN KEY (country_id) REFERENCES public.countries(id);

