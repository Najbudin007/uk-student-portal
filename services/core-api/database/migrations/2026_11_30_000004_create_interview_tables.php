<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Templates, sessions, answers with recordings, transcripts, evaluations, reviews and real-interview debriefs
 * (docs/spec/12 §3.3, §6.3, §7, §8; 13 §3).
 *
 * Ownership (rule 1): core-api writes everything here EXCEPT interview_answer_transcripts, interview_evaluations,
 * interview_answer_feedback and ai_usage_logs, which only the AI service writes (grants in migration 000006).
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        CREATE TABLE interview_templates (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          key VARCHAR(100) UNIQUE NULL,
          interview_type_id BIGINT NOT NULL REFERENCES interview_types(id),
          university_id BIGINT NULL REFERENCES universities(id),     -- NULL = general mock
          name VARCHAR(160) NOT NULL,
          format interview_format NOT NULL,
          purpose template_purpose NOT NULL DEFAULT 'full',          -- demo: the free 4-question demo (M-3)
          question_count SMALLINT NOT NULL CHECK (question_count BETWEEN 1 AND 30),
          prep_seconds SMALLINT NOT NULL CHECK (prep_seconds BETWEEN 0 AND 300),
          answer_seconds SMALLINT NOT NULL CHECK (answer_seconds BETWEEN 10 AND 600),
          max_follow_ups SMALLINT NOT NULL DEFAULT 0 CHECK (max_follow_ups BETWEEN 0 AND 10),
          id_check BOOLEAN NOT NULL DEFAULT true,
          shuffle_after_intro BOOLEAN NOT NULL DEFAULT false,
          prefer_university_questions BOOLEAN NOT NULL DEFAULT false,
          expected_minutes SMALLINT NULL CHECK (expected_minutes BETWEEN 1 AND 120),
          -- A university-specific format is a fact about that university (rule 4).
          platform VARCHAR(60) NULL,                                 -- e.g. 'enroly_cas_shield'
          source_url TEXT NULL,
          verification_status verification_status NOT NULL DEFAULT 'unverified',
          verified_at TIMESTAMPTZ NULL,
          verified_by BIGINT NULL REFERENCES users(id),
          status record_status NOT NULL DEFAULT 'draft',
          version INT NOT NULL DEFAULT 1,
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL,
          CONSTRAINT recorded_has_no_follow_ups CHECK (format = 'live' OR max_follow_ups = 0),
          CONSTRAINT university_template_verified_before_publish CHECK (
            university_id IS NULL OR status <> 'published' OR (verification_status = 'verified' AND source_url IS NOT NULL AND verified_by IS NOT NULL))
        );
        CREATE TRIGGER interview_templates_updated_at BEFORE UPDATE ON interview_templates FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        CREATE TABLE interview_template_slots (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          template_id BIGINT NOT NULL REFERENCES interview_templates(id) ON DELETE CASCADE,
          position SMALLINT NOT NULL CHECK (position >= 1),
          topic_id BIGINT NOT NULL REFERENCES interview_topics(id),
          question_count SMALLINT NOT NULL DEFAULT 1 CHECK (question_count >= 1),
          min_difficulty SMALLINT NULL CHECK (min_difficulty BETWEEN 1 AND 3),
          max_difficulty SMALLINT NULL CHECK (max_difficulty BETWEEN 1 AND 3),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (template_id, position),
          CHECK (min_difficulty IS NULL OR max_difficulty IS NULL OR min_difficulty <= max_difficulty)
        );

        CREATE TABLE interview_sessions (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          user_id BIGINT NOT NULL REFERENCES users(id),
          application_profile_id BIGINT NOT NULL REFERENCES application_profiles(id),
          interview_type_id BIGINT NOT NULL REFERENCES interview_types(id),
          template_id BIGINT NOT NULL REFERENCES interview_templates(id),
          template_snapshot JSONB NOT NULL,       -- timings and slots as used, so later template edits don't change history
          context_snapshot JSONB NOT NULL,        -- application profile as declared at start
          format interview_format NOT NULL,
          mode interview_mode NOT NULL DEFAULT 'real_conditions',
          status interview_status NOT NULL DEFAULT 'scheduled',
          seed VARCHAR(32) NOT NULL,
          first_question_shown_at TIMESTAMPTZ NULL,   -- the moment a credit is consumed (12 §10.3)
          ended_at TIMESTAMPTZ NULL,
          end_reason session_end_reason NULL,
          last_activity_at TIMESTAMPTZ NULL,
          tab_leave_count INT NOT NULL DEFAULT 0 CHECK (tab_leave_count >= 0),
          flagged_for_review_at TIMESTAMPTZ NULL,     -- student asks staff to review; this is consent to view recordings
          flag_reason VARCHAR(1000) NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL,
          CONSTRAINT ended_needs_reason CHECK ((ended_at IS NULL) = (end_reason IS NULL))
        );
        CREATE INDEX interview_sessions_user_recent ON interview_sessions (user_id, created_at DESC) WHERE deleted_at IS NULL;
        -- One active interview per student at a time.
        CREATE UNIQUE INDEX interview_sessions_one_active ON interview_sessions (user_id) WHERE status IN ('scheduled','in_progress') AND deleted_at IS NULL;
        CREATE TRIGGER interview_sessions_updated_at BEFORE UPDATE ON interview_sessions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        CREATE TABLE interview_session_questions (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          session_id BIGINT NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
          position SMALLINT NOT NULL CHECK (position >= 1),
          question_id BIGINT NULL REFERENCES interview_questions(id),              -- NULL for AI follow-ups
          question_version_id BIGINT NULL REFERENCES interview_question_versions(id),
          parent_id BIGINT NULL REFERENCES interview_session_questions(id),       -- the question a follow-up follows
          is_follow_up BOOLEAN NOT NULL DEFAULT false,
          topic_id BIGINT NOT NULL REFERENCES interview_topics(id),
          text_shown VARCHAR(1000) NOT NULL,                                        -- placeholders filled
          shown_at TIMESTAMPTZ NULL,
          answer_started_at TIMESTAMPTZ NULL,
          answer_ended_at TIMESTAMPTZ NULL,
          timed_out BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (session_id, position),
          CONSTRAINT follow_up_has_parent CHECK (is_follow_up = (parent_id IS NOT NULL)),
          CONSTRAINT bank_question_has_version CHECK (is_follow_up OR (question_id IS NOT NULL AND question_version_id IS NOT NULL)),
          CONSTRAINT answer_times_ordered CHECK (answer_ended_at IS NULL OR answer_started_at IS NULL OR answer_ended_at >= answer_started_at)
        );
        CREATE INDEX interview_session_questions_question ON interview_session_questions (question_id) WHERE question_id IS NOT NULL;

        -- One row per recording attempt. Recordings live in a PRIVATE bucket; only the object key is stored, never a URL (rule 16).
        CREATE TABLE interview_answers (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          session_question_id BIGINT NOT NULL REFERENCES interview_session_questions(id) ON DELETE CASCADE,
          attempt_no SMALLINT NOT NULL DEFAULT 1 CHECK (attempt_no BETWEEN 1 AND 3),
          is_submitted BOOLEAN NOT NULL DEFAULT false,
          duration_ms INT NULL CHECK (duration_ms >= 0),
          recording_status recording_status NOT NULL DEFAULT 'pending_upload',
          recording_key TEXT NULL CHECK (recording_key IS NULL OR recording_key !~ '^[a-z]+://'),
          recording_mime VARCHAR(60) NULL CHECK (recording_mime IS NULL OR recording_mime ~ '^(video|audio)/(webm|mp4)'),
          recording_bytes BIGINT NULL CHECK (recording_bytes BETWEEN 1 AND 62914560),
          recording_sha256 CHAR(64) NULL,
          uploaded_at TIMESTAMPTZ NULL,
          recording_expires_at TIMESTAMPTZ NULL,       -- set at upload from the retention policy (M-4)
          recording_deleted_at TIMESTAMPTZ NULL,
          transcript_flagged_at TIMESTAMPTZ NULL,      -- student says the transcript is wrong
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (session_question_id, attempt_no),
          CONSTRAINT uploaded_has_object CHECK (recording_status <> 'uploaded' OR (recording_key IS NOT NULL AND uploaded_at IS NOT NULL AND recording_expires_at IS NOT NULL)),
          CONSTRAINT removed_has_no_object CHECK (recording_status NOT IN ('deleted','expired','none') OR recording_key IS NULL),
          CONSTRAINT deleted_has_time CHECK (recording_status NOT IN ('deleted','expired') OR recording_deleted_at IS NOT NULL)
        );
        CREATE UNIQUE INDEX interview_answers_one_submitted ON interview_answers (session_question_id) WHERE is_submitted;
        CREATE INDEX interview_answers_retention ON interview_answers (recording_expires_at) WHERE recording_status = 'uploaded';
        CREATE TRIGGER interview_answers_updated_at BEFORE UPDATE ON interview_answers FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        -- Real conditions: one attempt per question, like the real interview. Practice: up to 3 (2 re-records).
        CREATE OR REPLACE FUNCTION enforce_answer_attempts() RETURNS trigger LANGUAGE plpgsql AS $$
        DECLARE m interview_mode;
        BEGIN
          SELECT s.mode INTO m FROM interview_session_questions q JOIN interview_sessions s ON s.id = q.session_id
           WHERE q.id = NEW.session_question_id;
          IF m = 'real_conditions' AND NEW.attempt_no > 1 THEN
            RAISE EXCEPTION 'Re-recording is not allowed in real-conditions mode' USING ERRCODE = 'check_violation';
          END IF;
          RETURN NEW;
        END $$;
        CREATE TRIGGER interview_answers_attempts BEFORE INSERT OR UPDATE OF attempt_no, session_question_id ON interview_answers
          FOR EACH ROW EXECUTE FUNCTION enforce_answer_attempts();

        -- AI-owned. Server-side transcription of each answer (12 §7.3).
        CREATE TABLE interview_answer_transcripts (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          answer_id BIGINT UNIQUE NOT NULL REFERENCES interview_answers(id) ON DELETE CASCADE,
          provider VARCHAR(40) NOT NULL,
          language VARCHAR(10) NOT NULL DEFAULT 'en',
          text TEXT NOT NULL,
          confidence NUMERIC(4,3) NULL CHECK (confidence BETWEEN 0 AND 1),
          word_count INT NOT NULL DEFAULT 0 CHECK (word_count >= 0),
          words_per_minute NUMERIC(6,2) NULL,
          filler_count INT NOT NULL DEFAULT 0 CHECK (filler_count >= 0),
          segments JSONB NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE TABLE evaluation_rubrics (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          code VARCHAR(48) NOT NULL,
          version INT NOT NULL CHECK (version >= 1),
          criteria JSONB NOT NULL,          -- [{key,label,weight,measures}], weights sum to 1 (validated in app + test)
          is_active BOOLEAN NOT NULL DEFAULT false,
          created_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (code, version)
        );
        CREATE UNIQUE INDEX evaluation_rubrics_one_active ON evaluation_rubrics (code) WHERE is_active;

        -- AI-owned. No column for a full model answer: rule 13 is structural.
        CREATE TABLE interview_evaluations (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          session_id BIGINT NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
          rubric_id BIGINT NOT NULL REFERENCES evaluation_rubrics(id),
          engine evaluation_engine NOT NULL,
          model VARCHAR(64) NULL,
          prompt_version VARCHAR(32) NULL,
          status evaluation_status NOT NULL DEFAULT 'queued',
          attempt SMALLINT NOT NULL DEFAULT 1 CHECK (attempt BETWEEN 1 AND 5),
          is_current BOOLEAN NOT NULL DEFAULT false,
          overall_score SMALLINT NULL CHECK (overall_score BETWEEN 0 AND 100),
          readiness readiness_band NULL,
          criteria_scores JSONB NOT NULL DEFAULT '[]',
          strengths JSONB NOT NULL DEFAULT '[]',
          improvements JSONB NOT NULL DEFAULT '[]',
          red_flags JSONB NOT NULL DEFAULT '[]',
          prep_plan JSONB NOT NULL DEFAULT '[]',
          recommended_question_ids BIGINT[] NOT NULL DEFAULT '{}',
          confidence NUMERIC(4,3) NULL CHECK (confidence BETWEEN 0 AND 1),
          needs_review BOOLEAN NOT NULL DEFAULT false,
          error_code VARCHAR(64) NULL,
          started_at TIMESTAMPTZ NULL,
          completed_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CONSTRAINT completed_has_scores CHECK (status <> 'completed' OR (overall_score IS NOT NULL AND readiness IS NOT NULL AND completed_at IS NOT NULL)),
          CONSTRAINT current_is_completed CHECK (NOT is_current OR status = 'completed'),
          CONSTRAINT ai_engine_has_model CHECK (engine <> 'ai' OR status <> 'completed' OR (model IS NOT NULL AND prompt_version IS NOT NULL))
        );
        CREATE UNIQUE INDEX interview_evaluations_one_current ON interview_evaluations (session_id) WHERE is_current;

        -- AI-owned. Per-question feedback: what a strong answer would cover + the student's own phrases to keep.
        CREATE TABLE interview_answer_feedback (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          evaluation_id BIGINT NOT NULL REFERENCES interview_evaluations(id) ON DELETE CASCADE,
          session_question_id BIGINT NOT NULL REFERENCES interview_session_questions(id) ON DELETE CASCADE,
          score SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 100),
          verdict answer_verdict NOT NULL,
          feedback TEXT NOT NULL,
          should_cover JSONB NOT NULL DEFAULT '[]',
          keep_phrases JSONB NOT NULL DEFAULT '[]',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (evaluation_id, session_question_id)
        );

        -- Staff corrections (12 §11). The AI's original stays untouched.
        CREATE TABLE evaluation_reviews (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          evaluation_id BIGINT NOT NULL REFERENCES interview_evaluations(id),
          reviewer_id BIGINT NOT NULL REFERENCES users(id),
          reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
          overall_score_override SMALLINT NULL CHECK (overall_score_override BETWEEN 0 AND 100),
          criteria_overrides JSONB NULL,
          comment TEXT NULL,
          visible_to_student BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE TABLE ai_prompts (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          feature VARCHAR(48) NOT NULL,
          version VARCHAR(32) NOT NULL,
          body TEXT NOT NULL,
          variables JSONB NOT NULL DEFAULT '[]',
          is_active BOOLEAN NOT NULL DEFAULT false,
          created_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (feature, version)
        );
        CREATE UNIQUE INDEX ai_prompts_one_active ON ai_prompts (feature) WHERE is_active;

        -- AI-owned. Partitioned monthly (default partition until the partition job exists).
        CREATE TABLE ai_usage_logs (
          id BIGSERIAL,
          user_id BIGINT NULL,
          session_id BIGINT NULL,
          feature VARCHAR(48) NOT NULL,
          model VARCHAR(64) NOT NULL,
          input_tokens INT NOT NULL DEFAULT 0,
          output_tokens INT NOT NULL DEFAULT 0,
          audio_seconds NUMERIC(8,2) NULL,
          cost_minor BIGINT NULL CHECK (cost_minor >= 0),
          currency CHAR(3) NULL,
          latency_ms INT NULL,
          status VARCHAR(16) NOT NULL,
          request_id VARCHAR(64) NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (id, created_at)
        ) PARTITION BY RANGE (created_at);
        CREATE TABLE ai_usage_logs_default PARTITION OF ai_usage_logs DEFAULT;

        -- Real-interview debrief (12 §3.3): what the student was really asked, and the outcome. Feeds the question bank.
        CREATE TABLE real_interview_reports (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          user_id BIGINT NOT NULL REFERENCES users(id),
          application_profile_id BIGINT NULL REFERENCES application_profiles(id),
          interview_type_id BIGINT NOT NULL REFERENCES interview_types(id),
          university_id BIGINT NULL REFERENCES universities(id),
          university_name VARCHAR(200) NULL,
          interview_date DATE NULL,
          outcome real_interview_outcome NOT NULL DEFAULT 'waiting',
          notes VARCHAR(2000) NULL,
          moderation_status moderation_status NOT NULL DEFAULT 'pending',
          moderated_by BIGINT NULL REFERENCES users(id),
          moderated_at TIMESTAMPTZ NULL,
          source_id BIGINT NULL REFERENCES question_sources(id),   -- the student_reported source created on approval
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL,
          CHECK (moderation_status = 'pending' OR (moderated_by IS NOT NULL AND moderated_at IS NOT NULL))
        );

        CREATE TABLE real_interview_report_items (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          report_id BIGINT NOT NULL REFERENCES real_interview_reports(id) ON DELETE CASCADE,
          question_id BIGINT NULL REFERENCES interview_questions(id),   -- ticked from our list
          free_text VARCHAR(500) NULL,                                  -- typed by the student
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CHECK (question_id IS NOT NULL OR free_text IS NOT NULL)
        );
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
        DROP TABLE IF EXISTS real_interview_report_items, real_interview_reports, ai_usage_logs, ai_prompts, evaluation_reviews,
          interview_answer_feedback, interview_evaluations, evaluation_rubrics, interview_answer_transcripts, interview_answers,
          interview_session_questions, interview_sessions, interview_template_slots, interview_templates CASCADE;
        DROP FUNCTION IF EXISTS enforce_answer_attempts();
        SQL);
    }
};
