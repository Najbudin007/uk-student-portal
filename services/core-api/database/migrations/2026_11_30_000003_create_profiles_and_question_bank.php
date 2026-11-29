<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Universities (minimal), application profiles and the question bank with provenance (docs/spec/12 §3, §5, §6; 13 §3).
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        -- Minimal university list for university-specific questions and templates. The full directory (02 §4) is future work.
        CREATE TABLE universities (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          country_id BIGINT NOT NULL REFERENCES countries(id),
          name VARCHAR(200) NOT NULL,
          slug VARCHAR(200) UNIQUE NOT NULL,
          city VARCHAR(100) NULL,
          website_url TEXT NULL,
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL
        );
        CREATE TRIGGER universities_updated_at BEFORE UPDATE ON universities FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        -- One per university/course a student applies to (12 §5.2). Only fields with a stated purpose (12 §5.3, rule 17).
        CREATE TABLE application_profiles (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          user_id BIGINT NOT NULL REFERENCES users(id),
          study_level study_level NOT NULL,
          university_id BIGINT NULL REFERENCES universities(id),
          university_name VARCHAR(200) NOT NULL,
          course_name VARCHAR(200) NOT NULL,
          city VARCHAR(100) NOT NULL,
          intake_year SMALLINT NOT NULL CHECK (intake_year BETWEEN 2024 AND 2100),
          intake_month SMALLINT NOT NULL CHECK (intake_month BETWEEN 1 AND 12),
          course_length_months SMALLINT NULL CHECK (course_length_months BETWEEN 1 AND 96),
          modules TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(modules) <= 6),
          currency CHAR(3) NOT NULL REFERENCES currencies(code),
          tuition_minor BIGINT NOT NULL CHECK (tuition_minor >= 0),
          deposit_paid_minor BIGINT NULL CHECK (deposit_paid_minor >= 0),
          scholarship_minor BIGINT NULL CHECK (scholarship_minor >= 0),
          funding_source funding_source NOT NULL,
          sponsor_relation VARCHAR(60) NULL,
          sponsor_occupation VARCHAR(100) NULL,
          previous_qualification VARCHAR(150) NOT NULL,
          previous_institution VARCHAR(200) NOT NULL,
          previous_grade VARCHAR(40) NULL,
          completed_year SMALLINT NOT NULL CHECK (completed_year BETWEEN 1970 AND 2100),
          gap_explanation VARCHAR(1000) NULL,
          work_experience VARCHAR(1000) NULL,
          english_test VARCHAR(60) NULL,
          accommodation_plan VARCHAR(500) NULL,
          career_goal VARCHAR(1000) NOT NULL,
          other_universities VARCHAR(500) NULL,
          previous_refusals BOOLEAN NOT NULL,
          refusal_details VARCHAR(300) NULL,           -- sensitive: hidden from staff without a recorded support reason
          family_in_uk BOOLEAN NOT NULL,
          plans_dependants BOOLEAN NOT NULL,
          last_used_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL,
          CONSTRAINT refusal_details_only_with_refusal CHECK (previous_refusals OR refusal_details IS NULL)
        );
        CREATE INDEX application_profiles_user ON application_profiles (user_id) WHERE deleted_at IS NULL;
        CREATE TRIGGER application_profiles_updated_at BEFORE UPDATE ON application_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        -- Destination-scoped interview types (rule 7): uk_pre_cas, uk_ukvi, warm_up.
        CREATE TABLE interview_types (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          country_id BIGINT NOT NULL REFERENCES countries(id),
          code VARCHAR(48) UNIQUE NOT NULL,
          name VARCHAR(120) NOT NULL,
          run_by VARCHAR(200) NOT NULL,
          description TEXT NOT NULL,
          is_active BOOLEAN NOT NULL DEFAULT true,
          display_order INT NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE TABLE interview_topics (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          code VARCHAR(48) UNIQUE NOT NULL,
          label VARCHAR(100) NOT NULL,
          country_id BIGINT NULL REFERENCES countries(id),   -- NULL = applies to any destination
          display_order INT NOT NULL DEFAULT 0,
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        -- Where a question came from (12 §3.2). Every source starts unverified; staff verify it in admin.
        CREATE TABLE question_sources (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          key VARCHAR(100) UNIQUE NOT NULL,
          title VARCHAR(255) NOT NULL,
          source_type question_source_type NOT NULL,
          publisher_name VARCHAR(200) NULL,
          publisher_type publisher_type NOT NULL DEFAULT 'unknown',
          university_id BIGINT NULL REFERENCES universities(id),
          content_kind source_content_kind NOT NULL,
          source_url TEXT NULL CHECK (source_url IS NULL OR source_url ~ '^https?://'),
          claim TEXT NOT NULL,                          -- what the source itself says about its questions, quoted
          reports_asked BOOLEAN NOT NULL DEFAULT false, -- the source says these questions were asked in real interviews
          reported_period CHAR(7) NULL CHECK (reported_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
          document_version VARCHAR(60) NULL,            -- e.g. 'Version 11/23' printed on a PDF
          captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          notes TEXT NULL,
          verification_status verification_status NOT NULL DEFAULT 'unverified',
          verified_at TIMESTAMPTZ NULL,
          verified_by BIGINT NULL REFERENCES users(id),
          verification_note TEXT NULL,
          submitted_by_user_id BIGINT NULL REFERENCES users(id),   -- in-app student or counsellor reports
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL,
          CONSTRAINT verified_needs_who_and_when CHECK (verification_status <> 'verified' OR (verified_at IS NOT NULL AND verified_by IS NOT NULL)),
          CONSTRAINT published_verified_needs_url_and_publisher CHECK (
            verification_status <> 'verified'
            OR source_type NOT IN ('official_published_guidance','university_practice_question')
            OR (source_url IS NOT NULL AND publisher_name IS NOT NULL)),
          CONSTRAINT reports_need_period_when_verified CHECK (
            verification_status <> 'verified' OR source_type NOT IN ('student_reported','counsellor_contributed') OR reported_period IS NOT NULL),
          -- Reports are, by definition, about real interviews; our own practice questions never are.
          CONSTRAINT reports_are_asked CHECK (source_type NOT IN ('student_reported','counsellor_contributed') OR reports_asked),
          CONSTRAINT platform_questions_never_asked CHECK (source_type <> 'platform_generated_practice' OR NOT reports_asked)
        );
        CREATE TRIGGER question_sources_updated_at BEFORE UPDATE ON question_sources FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        CREATE TABLE question_source_interview_types (
          source_id BIGINT NOT NULL REFERENCES question_sources(id) ON DELETE CASCADE,
          interview_type_id BIGINT NOT NULL REFERENCES interview_types(id),
          PRIMARY KEY (source_id, interview_type_id)
        );

        -- Topic-level evidence ("students report being asked about finances"). Never turns a question into "previously asked".
        CREATE TABLE question_source_topics (
          source_id BIGINT NOT NULL REFERENCES question_sources(id) ON DELETE CASCADE,
          topic_id BIGINT NOT NULL REFERENCES interview_topics(id),
          PRIMARY KEY (source_id, topic_id)
        );

        CREATE TABLE interview_questions (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          key VARCHAR(100) UNIQUE NULL,
          topic_id BIGINT NOT NULL REFERENCES interview_topics(id),
          difficulty SMALLINT NULL CHECK (difficulty BETWEEN 1 AND 3),   -- NULL = not yet rated
          study_level study_level NULL,                                  -- NULL = any level
          university_id BIGINT NULL REFERENCES universities(id),         -- NULL = general
          subject_area VARCHAR(100) NULL,
          status question_status NOT NULL DEFAULT 'draft',
          current_version_id BIGINT NULL,
          reviewed_by BIGINT NULL REFERENCES users(id),
          reviewed_at TIMESTAMPTZ NULL,
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL,
          CONSTRAINT approved_needs_reviewer CHECK (status <> 'approved' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND current_version_id IS NOT NULL))
        );
        CREATE INDEX interview_questions_selectable ON interview_questions (topic_id, status) WHERE deleted_at IS NULL;
        CREATE TRIGGER interview_questions_updated_at BEFORE UPDATE ON interview_questions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        -- Wording is versioned and immutable: past sessions keep the exact text they used.
        CREATE TABLE interview_question_versions (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          question_id BIGINT NOT NULL REFERENCES interview_questions(id),
          version INT NOT NULL CHECK (version >= 1),
          text VARCHAR(500) NOT NULL,                       -- may use {university}, {course}, {tuition}, …
          condition JSONB NOT NULL DEFAULT '{}',            -- e.g. {"gap_years_gte": 1}
          what_assessors_look_for TEXT NULL,
          follow_up_hints JSONB NOT NULL DEFAULT '[]',
          created_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (question_id, version)
        );
        CREATE TRIGGER interview_question_versions_immutable BEFORE UPDATE OR DELETE ON interview_question_versions FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
        ALTER TABLE interview_questions ADD CONSTRAINT interview_questions_current_version_fk
          FOREIGN KEY (current_version_id) REFERENCES interview_question_versions(id) DEFERRABLE INITIALLY DEFERRED;

        -- Pre-CAS and UKVI stay separate: a question is in a category only if it is tagged to it.
        CREATE TABLE interview_question_types (
          question_id BIGINT NOT NULL REFERENCES interview_questions(id) ON DELETE CASCADE,
          interview_type_id BIGINT NOT NULL REFERENCES interview_types(id),
          PRIMARY KEY (question_id, interview_type_id)
        );

        CREATE TABLE question_source_links (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          question_id BIGINT NOT NULL REFERENCES interview_questions(id),
          source_id BIGINT NOT NULL REFERENCES question_sources(id),
          match_type source_match_type NOT NULL,
          source_text TEXT NOT NULL,                        -- exact wording in the source (a guidance statement for 'paraphrase')
          source_locator VARCHAR(200) NULL,                 -- e.g. section heading or page
          created_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (question_id, source_id)
        );
        CREATE INDEX question_source_links_source ON question_source_links (source_id);

        CREATE TABLE preparation_tips (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          key VARCHAR(100) UNIQUE NOT NULL,
          source_id BIGINT NULL REFERENCES question_sources(id),
          text VARCHAR(600) NOT NULL,
          is_highlighted BOOLEAN NOT NULL DEFAULT false,
          placements TEXT[] NOT NULL DEFAULT '{guide}' CHECK (placements <@ ARRAY['guide','pre_session','report']::text[] AND cardinality(placements) > 0),
          status record_status NOT NULL DEFAULT 'draft',
          display_order INT NOT NULL DEFAULT 0,
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL
        );

        -- What a student may be told about a question's origin, PER INTERVIEW CONTEXT (M-6, 2026-11-30).
        -- A question tagged for both Pre-CAS and UKVI is "reported as asked" in a context only if a VERIFIED source that
        -- reports real questions covers that same interview type. Suitable-for-both never implies asked-in-both.
        CREATE VIEW interview_question_provenance AS
        SELECT q.id AS question_id,
               qt.interview_type_id,
               count(s.id) FILTER (WHERE in_ctx)                                                       AS source_count,
               count(s.id) FILTER (WHERE in_ctx AND s.verification_status = 'verified')                AS verified_source_count,
               COALESCE(bool_or(in_ctx), false)                                                       AS context_supported,
               COALESCE(bool_or(in_ctx AND s.verification_status = 'verified' AND s.reports_asked), false)         AS reported_as_asked,
               COALESCE(bool_or(in_ctx AND s.verification_status = 'verified'
                                AND s.source_type <> 'platform_generated_practice'), false)           AS counts_as_sourced,
               (array_agg(s.id ORDER BY s.reports_asked DESC, array_position(
                   ARRAY['official_published_guidance','student_reported','counsellor_contributed','university_practice_question','platform_generated_practice']::question_source_type[],
                   s.source_type), s.verified_at DESC)
                 FILTER (WHERE in_ctx AND s.verification_status = 'verified'
                               AND s.source_type <> 'platform_generated_practice'))[1]                AS badge_source_id
        FROM interview_questions q
        JOIN interview_question_types qt ON qt.question_id = q.id
        LEFT JOIN question_source_links l ON l.question_id = q.id
        LEFT JOIN question_sources s ON s.id = l.source_id AND s.deleted_at IS NULL
        LEFT JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM question_source_interview_types sit
                                          WHERE sit.source_id = s.id AND sit.interview_type_id = qt.interview_type_id) AS in_ctx) c ON true
        WHERE q.deleted_at IS NULL
        GROUP BY q.id, qt.interview_type_id;

        -- A question can be APPROVED for an interview type only if a VERIFIED source covers that interview type
        -- ("reuse across both interview types when the source supports both"; unverified sources such as an unknown
        -- publisher keep their questions unapproved). Deferred, so tags and links can be written in any order inside
        -- one transaction. Unverifying a source never silently un-approves; staff re-review via admin (Phase 2).
        CREATE OR REPLACE FUNCTION assert_question_contexts_supported(qid BIGINT) RETURNS void LANGUAGE plpgsql AS $$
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
        CREATE OR REPLACE FUNCTION check_question_contexts() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF TG_TABLE_NAME = 'interview_question_types' THEN PERFORM assert_question_contexts_supported(NEW.question_id);
          ELSE PERFORM assert_question_contexts_supported(NEW.id); END IF;
          RETURN NULL;
        END $$;
        CREATE CONSTRAINT TRIGGER interview_questions_contexts AFTER INSERT OR UPDATE OF status ON interview_questions
          DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_question_contexts();
        CREATE CONSTRAINT TRIGGER interview_question_types_contexts AFTER INSERT ON interview_question_types
          DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_question_contexts();
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
        DROP VIEW IF EXISTS interview_question_provenance;
        DROP FUNCTION IF EXISTS check_question_contexts() CASCADE;
        DROP FUNCTION IF EXISTS assert_question_contexts_supported(BIGINT);
        DROP TABLE IF EXISTS preparation_tips, question_source_links, interview_question_types, interview_question_versions,
          interview_questions, question_source_topics, question_source_interview_types, question_sources, interview_topics,
          interview_types, application_profiles, universities CASCADE;
        SQL);
    }
};
