<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Decisions of 2026-12-02 (docs/spec/15):
 *
 * Tenancy (docs/spec/11, defaults D-1…D-12 accepted): one tenant = one consultancy and its students. Students join a
 * consultancy with its invite code and an explicit consent; one active link per student (D-1). Platform staff see
 * every tenant. Orders and sessions record the tenant at the time, for revenue reporting.
 *
 * University interview patterns: a pattern is an interview template with an interaction style, ordered stages,
 * presentation rules, an interviewer persona, its own rubric and report format, linked sources, and a version chain
 * (edit -> submit -> approve -> publish). Students see only published patterns, and a university-specific pattern can
 * be published only once it is verified against a source (enforced below and in migration 000004).
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        -- ---------- Tenancy ----------
        CREATE TYPE consultancy_status AS ENUM ('applied','under_review','approved','suspended','rejected');
        CREATE TYPE consultancy_link_status AS ENUM ('active','ended');

        CREATE TABLE consultancies (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          name VARCHAR(200) NOT NULL,
          slug VARCHAR(200) UNIQUE NOT NULL,
          legal_name VARCHAR(200) NULL,
          registration_number VARCHAR(60) NULL,          -- PAN/VAT or company registration
          contact_name VARCHAR(160) NULL,
          contact_email VARCHAR(191) NULL,
          contact_phone VARCHAR(32) NULL,
          city VARCHAR(100) NULL,
          country_id BIGINT NOT NULL REFERENCES countries(id),
          status consultancy_status NOT NULL DEFAULT 'under_review',
          invite_code VARCHAR(16) UNIQUE NOT NULL CHECK (invite_code ~ '^[A-Z0-9]{6,16}$'),
          approved_by BIGINT NULL REFERENCES users(id),
          approved_at TIMESTAMPTZ NULL,
          status_reason VARCHAR(500) NULL,
          notes TEXT NULL,
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL,
          CONSTRAINT approved_needs_approver CHECK (status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL))
        );
        CREATE TRIGGER consultancies_updated_at BEFORE UPDATE ON consultancies FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        CREATE TABLE consultancy_status_events (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          consultancy_id BIGINT NOT NULL REFERENCES consultancies(id),
          from_status consultancy_status NULL,
          to_status consultancy_status NOT NULL,
          reason VARCHAR(500) NULL,
          actor_id BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TRIGGER consultancy_status_events_append_only BEFORE UPDATE OR DELETE ON consultancy_status_events FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

        -- Rule 10: the link never gives a consultancy ownership; what it may see is governed by the consent (D-2).
        CREATE TABLE student_consultancy_links (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          student_id BIGINT NOT NULL REFERENCES users(id),
          consultancy_id BIGINT NOT NULL REFERENCES consultancies(id),
          status consultancy_link_status NOT NULL DEFAULT 'active',
          source VARCHAR(20) NOT NULL CHECK (source IN ('invite_code','staff')),
          share_history BOOLEAN NOT NULL DEFAULT false,     -- interviews from before the link are shared too
          share_recordings BOOLEAN NOT NULL DEFAULT false,  -- D-2: recordings only if the student opts in
          consent_id BIGINT NULL REFERENCES consents(id),
          started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          ended_at TIMESTAMPTZ NULL,
          ended_reason VARCHAR(200) NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CONSTRAINT ended_has_time CHECK ((status = 'ended') = (ended_at IS NOT NULL))
        );
        CREATE UNIQUE INDEX student_consultancy_one_active ON student_consultancy_links (student_id) WHERE status = 'active';   -- D-1
        CREATE INDEX student_consultancy_by_tenant ON student_consultancy_links (consultancy_id, status);
        CREATE TRIGGER student_consultancy_links_updated_at BEFORE UPDATE ON student_consultancy_links FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        ALTER TABLE consents DROP CONSTRAINT IF EXISTS consents_type_check;
        ALTER TABLE consents ADD CONSTRAINT consents_type_check CHECK (type IN ('terms','privacy','marketing','ai_processing','recording','session_review','share_interview_data_with_consultancy'));

        -- Attribution at the time of the event (never rewritten when a student later changes consultancy).
        ALTER TABLE orders ADD COLUMN consultancy_id BIGINT NULL REFERENCES consultancies(id);
        ALTER TABLE interview_sessions ADD COLUMN consultancy_id BIGINT NULL REFERENCES consultancies(id);
        CREATE INDEX orders_consultancy ON orders (consultancy_id, paid_at) WHERE consultancy_id IS NOT NULL;
        CREATE INDEX orders_paid ON orders (paid_at) WHERE status = 'paid';

        -- ---------- University interview patterns ----------
        CREATE TYPE interaction_style AS ENUM ('ai_recorded','ai_live','human_simulation');

        ALTER TABLE universities
          ADD COLUMN short_name VARCHAR(60) NULL,
          ADD COLUMN former_names TEXT[] NOT NULL DEFAULT '{}';

        ALTER TABLE interview_templates
          ADD COLUMN interaction_style interaction_style NOT NULL DEFAULT 'ai_recorded',
          ADD COLUMN stages JSONB NOT NULL DEFAULT '[]',          -- [{type: id_check|intro|questions|closing, text?}]
          ADD COLUMN presentation JSONB NOT NULL DEFAULT '{}',    -- {show_question_text, show_timer, acknowledgements}
          ADD COLUMN interviewer JSONB NOT NULL DEFAULT '{}',     -- {name, role, tone}
          ADD COLUMN rubric_id BIGINT NULL REFERENCES evaluation_rubrics(id),
          ADD COLUMN report_format VARCHAR(16) NOT NULL DEFAULT 'full' CHECK (report_format IN ('full','summary')),
          ADD COLUMN guidance_summary TEXT NULL,                 -- what the sources say, in plain words, for staff and students
          ADD COLUMN assumptions JSONB NOT NULL DEFAULT '[]',     -- settings NOT taken from a source: [{field, value, note}]
          ADD COLUMN family_key VARCHAR(100) NULL,               -- stable identity across versions
          ADD COLUMN supersedes_id BIGINT NULL REFERENCES interview_templates(id),
          ADD COLUMN change_note VARCHAR(500) NULL,
          ADD COLUMN submitted_by BIGINT NULL REFERENCES users(id),
          ADD COLUMN submitted_at TIMESTAMPTZ NULL,
          ADD COLUMN approved_by BIGINT NULL REFERENCES users(id),
          ADD COLUMN approved_at TIMESTAMPTZ NULL;
        UPDATE interview_templates SET interaction_style = 'ai_live' WHERE format = 'live';
        ALTER TABLE interview_templates
          ADD CONSTRAINT recorded_style_matches_format CHECK (interaction_style <> 'ai_recorded' OR format = 'recorded'),
          ADD CONSTRAINT live_styles_match_format CHECK (interaction_style = 'ai_recorded' OR format = 'live'),
          -- A university pattern reaches students only after verification AND an approval by a named staff member.
          ADD CONSTRAINT university_pattern_approved_before_publish CHECK (university_id IS NULL OR status <> 'published' OR approved_by IS NOT NULL);
        UPDATE interview_templates SET family_key = key WHERE family_key IS NULL;
        CREATE UNIQUE INDEX interview_templates_one_version ON interview_templates (family_key, version) WHERE family_key IS NOT NULL;
        CREATE UNIQUE INDEX interview_templates_one_published ON interview_templates (family_key) WHERE status = 'published' AND deleted_at IS NULL;

        -- Where a pattern's format comes from: official guidance, student reports or counsellor input (12 §3.2 types).
        CREATE TABLE interview_template_sources (
          template_id BIGINT NOT NULL REFERENCES interview_templates(id) ON DELETE CASCADE,
          source_id BIGINT NOT NULL REFERENCES question_sources(id),
          supports VARCHAR(300) NULL,          -- what this source supports, e.g. "format: live Teams call; topics"
          PRIMARY KEY (template_id, source_id)
        );

        -- "My university isn't listed": students ask; staff verify and configure, then mark it available.
        CREATE TABLE university_pattern_requests (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          user_id BIGINT NOT NULL REFERENCES users(id),
          university_id BIGINT NULL REFERENCES universities(id),
          university_name VARCHAR(200) NOT NULL,
          interview_kind VARCHAR(20) NOT NULL DEFAULT 'not_sure' CHECK (interview_kind IN ('ai_recorded','live_human','not_sure')),
          notes VARCHAR(1000) NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','available','declined')),
          response_note VARCHAR(500) NULL,
          resolved_by BIGINT NULL REFERENCES users(id),
          resolved_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX university_pattern_requests_open ON university_pattern_requests (status, created_at);
        CREATE TRIGGER university_pattern_requests_updated_at BEFORE UPDATE ON university_pattern_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
        DROP TABLE IF EXISTS university_pattern_requests, interview_template_sources CASCADE;
        DROP INDEX IF EXISTS interview_templates_one_published; DROP INDEX IF EXISTS interview_templates_one_version;
        ALTER TABLE interview_templates DROP CONSTRAINT IF EXISTS university_pattern_approved_before_publish,
          DROP CONSTRAINT IF EXISTS live_styles_match_format, DROP CONSTRAINT IF EXISTS recorded_style_matches_format,
          DROP COLUMN IF EXISTS interaction_style, DROP COLUMN IF EXISTS stages, DROP COLUMN IF EXISTS presentation,
          DROP COLUMN IF EXISTS interviewer, DROP COLUMN IF EXISTS rubric_id, DROP COLUMN IF EXISTS report_format,
          DROP COLUMN IF EXISTS guidance_summary, DROP COLUMN IF EXISTS assumptions, DROP COLUMN IF EXISTS family_key,
          DROP COLUMN IF EXISTS supersedes_id, DROP COLUMN IF EXISTS change_note, DROP COLUMN IF EXISTS submitted_by,
          DROP COLUMN IF EXISTS submitted_at, DROP COLUMN IF EXISTS approved_by, DROP COLUMN IF EXISTS approved_at;
        ALTER TABLE universities DROP COLUMN IF EXISTS short_name, DROP COLUMN IF EXISTS former_names;
        DROP TYPE IF EXISTS interaction_style;
        DROP INDEX IF EXISTS orders_paid; DROP INDEX IF EXISTS orders_consultancy;
        ALTER TABLE interview_sessions DROP COLUMN IF EXISTS consultancy_id;
        ALTER TABLE orders DROP COLUMN IF EXISTS consultancy_id;
        ALTER TABLE consents DROP CONSTRAINT IF EXISTS consents_type_check;
        ALTER TABLE consents ADD CONSTRAINT consents_type_check CHECK (type IN ('terms','privacy','marketing','ai_processing','recording','session_review'));
        DROP TABLE IF EXISTS student_consultancy_links, consultancy_status_events, consultancies CASCADE;
        DROP TYPE IF EXISTS consultancy_link_status, consultancy_status;
        SQL);
    }
};
