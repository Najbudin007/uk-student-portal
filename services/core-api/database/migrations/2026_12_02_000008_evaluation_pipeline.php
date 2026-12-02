<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Evidence-based, auditable evaluation pipeline (docs/spec/12 §7.3, §8; 13 §2.1, decisions of 2026-12-02).
 *
 * - Each answer is evaluated on its own against the rubric. Every criterion score carries verbatim evidence quoted from
 *   the student's transcript (validated by the AI service), so interview_answer_feedback gains per-criterion scores,
 *   strengths, weaknesses, red flags, confidence and review flags.
 * - Every evaluation snapshots the rubric code, version and weights it used, the model, the prompt version and the
 *   transcription provider/model, so a score can always be traced to exactly what produced it.
 * - The pipeline state lives on the session (core-owned): queued -> transcribing -> evaluating -> done/failed, with
 *   attempts and the last error, so the job is retryable and resumable.
 * - Calibration (12 §8.5): golden scripted answers and counsellor-scored answers, scored by staff, then compared with
 *   AI runs. Core-owned: they are staff data, not student evaluations.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        CREATE TYPE evaluation_pipeline_state AS ENUM ('not_started','queued','transcribing','evaluating','completed','failed');
        CREATE TYPE calibration_source AS ENUM ('golden_set','counsellor_set');
        CREATE TYPE calibration_run_status AS ENUM ('queued','running','completed','failed');

        ALTER TABLE interview_sessions
          ADD COLUMN pipeline_state evaluation_pipeline_state NOT NULL DEFAULT 'not_started',
          ADD COLUMN pipeline_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (pipeline_attempts >= 0),
          ADD COLUMN pipeline_error VARCHAR(300) NULL,
          ADD COLUMN pipeline_queued_at TIMESTAMPTZ NULL,
          ADD COLUMN pipeline_finished_at TIMESTAMPTZ NULL,
          ADD COLUMN submitted_at TIMESTAMPTZ NULL;
        CREATE INDEX interview_sessions_pipeline ON interview_sessions (pipeline_state) WHERE pipeline_state IN ('queued','transcribing','evaluating','failed');

        -- Transcription audit: which model produced it, how long the audio was, and whether it is too unsure to grade.
        ALTER TABLE interview_answer_transcripts
          ADD COLUMN model VARCHAR(64) NULL,
          ADD COLUMN audio_seconds NUMERIC(8,2) NULL CHECK (audio_seconds >= 0),
          ADD COLUMN low_confidence BOOLEAN NOT NULL DEFAULT false,
          ADD COLUMN request_id VARCHAR(100) NULL;

        ALTER TABLE interview_evaluations
          ADD COLUMN rubric_code VARCHAR(48) NULL,
          ADD COLUMN rubric_version INT NULL,
          ADD COLUMN scoring_snapshot JSONB NULL,          -- weights, bands and caps used for the final score
          ADD COLUMN transcription_provider VARCHAR(40) NULL,
          ADD COLUMN transcription_model VARCHAR(64) NULL,
          ADD COLUMN summary TEXT NULL,
          ADD COLUMN review_reasons TEXT[] NOT NULL DEFAULT '{}',
          ADD CONSTRAINT completed_has_rubric_snapshot CHECK (status <> 'completed' OR (rubric_code IS NOT NULL AND rubric_version IS NOT NULL AND scoring_snapshot IS NOT NULL));

        -- Per-answer evaluation. criteria_scores: [{key, score (0-100), level (1-5), evidence: [verbatim quotes], reason}].
        -- Still no column for a full model answer (rule 13).
        ALTER TABLE interview_answer_feedback
          ADD COLUMN criteria_scores JSONB NOT NULL DEFAULT '[]',
          ADD COLUMN strengths JSONB NOT NULL DEFAULT '[]',
          ADD COLUMN weaknesses JSONB NOT NULL DEFAULT '[]',
          ADD COLUMN red_flags JSONB NOT NULL DEFAULT '[]',
          ADD COLUMN unverifiable_claims JSONB NOT NULL DEFAULT '[]',
          ADD COLUMN confidence NUMERIC(4,3) NULL CHECK (confidence BETWEEN 0 AND 1),
          ADD COLUMN needs_review BOOLEAN NOT NULL DEFAULT false,
          ADD COLUMN review_reasons TEXT[] NOT NULL DEFAULT '{}',
          ADD COLUMN model VARCHAR(64) NULL,
          ADD COLUMN prompt_version VARCHAR(32) NULL,
          ADD COLUMN llm_attempts SMALLINT NOT NULL DEFAULT 1 CHECK (llm_attempts BETWEEN 0 AND 5);

        -- Staff corrections may target one answer, not just the whole interview.
        ALTER TABLE evaluation_reviews
          ADD COLUMN answer_overrides JSONB NULL,          -- [{session_question_id, score, comment}]
          ADD COLUMN resolves_review BOOLEAN NOT NULL DEFAULT true;
        CREATE INDEX evaluation_reviews_evaluation ON evaluation_reviews (evaluation_id, created_at DESC);

        CREATE TABLE calibration_items (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          source calibration_source NOT NULL,
          key VARCHAR(100) UNIQUE NULL,                    -- stable id for golden-set items loaded from file
          interview_type_id BIGINT NOT NULL REFERENCES interview_types(id),
          study_level study_level NOT NULL,
          topic_id BIGINT NOT NULL REFERENCES interview_topics(id),
          question_text VARCHAR(1000) NOT NULL,
          answer_text TEXT NOT NULL CHECK (length(trim(answer_text)) > 0),
          duration_ms INT NOT NULL CHECK (duration_ms > 0),
          answer_seconds_limit SMALLINT NOT NULL DEFAULT 120,
          profile_snapshot JSONB NOT NULL,                 -- anonymised application profile the answer is checked against
          earlier_answers JSONB NOT NULL DEFAULT '[]',     -- [{question, answer}] for consistency checks
          expected JSONB NOT NULL DEFAULT '{}',            -- golden set: {overall_min, overall_max, red_flags: [...], band}
          notes TEXT NULL,
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL
        );
        CREATE TRIGGER calibration_items_updated_at BEFORE UPDATE ON calibration_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        -- A counsellor's (staff member's) independent human score for one item. One score per scorer per item.
        CREATE TABLE calibration_scores (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          item_id BIGINT NOT NULL REFERENCES calibration_items(id) ON DELETE CASCADE,
          scorer_id BIGINT NOT NULL REFERENCES users(id),
          criteria JSONB NOT NULL,                         -- {relevance: 0-100, knowledge: ..., ...}
          overall SMALLINT NOT NULL CHECK (overall BETWEEN 0 AND 100),
          red_flags JSONB NOT NULL DEFAULT '[]',
          notes TEXT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (item_id, scorer_id)
        );
        CREATE TRIGGER calibration_scores_updated_at BEFORE UPDATE ON calibration_scores FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        CREATE TABLE calibration_runs (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          source calibration_source NULL,                  -- NULL = all items
          status calibration_run_status NOT NULL DEFAULT 'queued',
          model VARCHAR(64) NULL,
          prompt_version VARCHAR(32) NULL,
          rubric_code VARCHAR(48) NOT NULL,
          rubric_version INT NOT NULL,
          item_count INT NOT NULL DEFAULT 0,
          metrics JSONB NULL,                              -- MAE overall and per criterion, band agreement, flag recall, length bias
          error VARCHAR(300) NULL,
          started_at TIMESTAMPTZ NULL,
          completed_at TIMESTAMPTZ NULL,
          created_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TRIGGER calibration_runs_updated_at BEFORE UPDATE ON calibration_runs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        CREATE TABLE calibration_run_results (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          run_id BIGINT NOT NULL REFERENCES calibration_runs(id) ON DELETE CASCADE,
          item_id BIGINT NOT NULL REFERENCES calibration_items(id) ON DELETE CASCADE,
          overall SMALLINT NULL CHECK (overall BETWEEN 0 AND 100),
          criteria JSONB NULL,
          red_flags JSONB NOT NULL DEFAULT '[]',
          output JSONB NULL,                               -- the validated per-answer evaluation
          needs_review BOOLEAN NOT NULL DEFAULT false,
          error VARCHAR(300) NULL,
          latency_ms INT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (run_id, item_id)
        );
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
        DROP TABLE IF EXISTS calibration_run_results, calibration_runs, calibration_scores, calibration_items CASCADE;
        DROP INDEX IF EXISTS evaluation_reviews_evaluation;
        ALTER TABLE evaluation_reviews DROP COLUMN IF EXISTS answer_overrides, DROP COLUMN IF EXISTS resolves_review;
        ALTER TABLE interview_answer_feedback DROP COLUMN IF EXISTS criteria_scores, DROP COLUMN IF EXISTS strengths,
          DROP COLUMN IF EXISTS weaknesses, DROP COLUMN IF EXISTS red_flags, DROP COLUMN IF EXISTS unverifiable_claims,
          DROP COLUMN IF EXISTS confidence, DROP COLUMN IF EXISTS needs_review, DROP COLUMN IF EXISTS review_reasons,
          DROP COLUMN IF EXISTS model, DROP COLUMN IF EXISTS prompt_version, DROP COLUMN IF EXISTS llm_attempts;
        ALTER TABLE interview_evaluations DROP CONSTRAINT IF EXISTS completed_has_rubric_snapshot,
          DROP COLUMN IF EXISTS rubric_code, DROP COLUMN IF EXISTS rubric_version, DROP COLUMN IF EXISTS scoring_snapshot,
          DROP COLUMN IF EXISTS transcription_provider, DROP COLUMN IF EXISTS transcription_model, DROP COLUMN IF EXISTS summary,
          DROP COLUMN IF EXISTS review_reasons;
        ALTER TABLE interview_answer_transcripts DROP COLUMN IF EXISTS model, DROP COLUMN IF EXISTS audio_seconds,
          DROP COLUMN IF EXISTS low_confidence, DROP COLUMN IF EXISTS request_id;
        DROP INDEX IF EXISTS interview_sessions_pipeline;
        ALTER TABLE interview_sessions DROP COLUMN IF EXISTS pipeline_state, DROP COLUMN IF EXISTS pipeline_attempts,
          DROP COLUMN IF EXISTS pipeline_error, DROP COLUMN IF EXISTS pipeline_queued_at, DROP COLUMN IF EXISTS pipeline_finished_at,
          DROP COLUMN IF EXISTS submitted_at;
        DROP TYPE IF EXISTS calibration_run_status, calibration_source, evaluation_pipeline_state;
        SQL);
    }
};
