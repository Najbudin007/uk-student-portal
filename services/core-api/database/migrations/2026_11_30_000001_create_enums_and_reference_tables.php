<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Enums and reference tables (docs/spec/02 §1–2, docs/spec/13 §3).
 * Native PostgreSQL enums follow 02; values are only ever added, never renamed.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        CREATE EXTENSION IF NOT EXISTS citext;
        CREATE EXTENSION IF NOT EXISTS btree_gist;

        -- shared (02 §1)
        CREATE TYPE country_status      AS ENUM ('active','inactive','coming_soon');
        CREATE TYPE record_status       AS ENUM ('draft','in_review','published','archived');
        CREATE TYPE verification_status AS ENUM ('unverified','verified','stale','disputed');
        CREATE TYPE english_test        AS ENUM ('ielts_academic','ielts_ukvi','pte_academic','toefl_ibt','duolingo','cambridge','other');
        CREATE TYPE user_type           AS ENUM ('student','staff','counsellor','consultancy_user');
        CREATE TYPE user_status         AS ENUM ('pending','active','suspended','deleted');
        CREATE TYPE interview_status    AS ENUM ('scheduled','in_progress','completed','evaluating','evaluated','abandoned','failed');

        -- MVP (13 §3)
        CREATE TYPE study_level           AS ENUM ('undergraduate','postgraduate');
        CREATE TYPE funding_source        AS ENUM ('family','self','loan','scholarship','mixed');
        CREATE TYPE question_status       AS ENUM ('draft','in_review','approved','retired');
        -- M-6 (2026-11-30): the five source classifications. Whether a source says questions were ASKED is a separate flag.
        CREATE TYPE question_source_type  AS ENUM ('official_published_guidance','university_practice_question','student_reported','counsellor_contributed','platform_generated_practice');
        CREATE TYPE publisher_type        AS ENUM ('government','university','college','agent','community','internal','unknown');
        CREATE TYPE source_content_kind   AS ENUM ('questions','topics');
        CREATE TYPE source_match_type     AS ENUM ('exact','adapted','paraphrase');
        CREATE TYPE interview_format      AS ENUM ('recorded','live');
        CREATE TYPE template_purpose      AS ENUM ('full','demo');
        CREATE TYPE interview_mode        AS ENUM ('real_conditions','practice');
        CREATE TYPE session_end_reason    AS ENUM ('completed','ended_by_student','timed_out','platform_failure');
        CREATE TYPE recording_status      AS ENUM ('none','pending_upload','uploaded','upload_failed','deleted','expired');
        CREATE TYPE evaluation_status     AS ENUM ('queued','running','completed','failed');
        CREATE TYPE evaluation_engine     AS ENUM ('ai','basic_fallback');
        CREATE TYPE readiness_band        AS ENUM ('not_ready','borderline','ready');
        CREATE TYPE answer_verdict        AS ENUM ('strong','adequate','weak');
        CREATE TYPE real_interview_outcome AS ENUM ('pass','resit','fail','waiting','prefer_not_to_say');
        CREATE TYPE moderation_status     AS ENUM ('pending','approved','rejected','merged');
        CREATE TYPE credit_type           AS ENUM ('demo','interview');   -- demo: the one free 4-question demo; interview: NPR 500
        CREATE TYPE credit_reason         AS ENUM ('free_demo','purchase','admin_adjustment','session_start','session_refund','refund_reversal','expiry');
        CREATE TYPE order_status          AS ENUM ('pending','paid','failed','expired','cancelled','refunded','partially_refunded');
        CREATE TYPE payment_provider      AS ENUM ('esewa','khalti');
        CREATE TYPE payment_attempt_status AS ENUM ('initiated','pending','completed','failed','expired','refunded');
        CREATE TYPE payment_event_kind    AS ENUM ('redirect','webhook','status_lookup');
        CREATE TYPE refund_status         AS ENUM ('requested','completed','failed');

        -- Shared trigger: keep updated_at honest.
        CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

        -- Shared trigger: append-only tables.
        CREATE OR REPLACE FUNCTION forbid_update_delete() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION '% is append-only (% blocked)', TG_TABLE_NAME, TG_OP USING ERRCODE = 'restrict_violation'; END $$;

        CREATE TABLE currencies (
          code CHAR(3) PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
          name VARCHAR(64) NOT NULL,
          minor_unit SMALLINT NOT NULL DEFAULT 2 CHECK (minor_unit BETWEEN 0 AND 4),
          symbol VARCHAR(8) NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE TABLE countries (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          iso2 CHAR(2) UNIQUE NOT NULL CHECK (iso2 ~ '^[A-Z]{2}$'),
          iso3 CHAR(3) UNIQUE NOT NULL CHECK (iso3 ~ '^[A-Z]{3}$'),
          name VARCHAR(128) NOT NULL,
          slug VARCHAR(128) UNIQUE NOT NULL,
          default_currency CHAR(3) NOT NULL REFERENCES currencies(code),
          is_destination BOOLEAN NOT NULL DEFAULT false,
          is_source BOOLEAN NOT NULL DEFAULT true,
          status country_status NOT NULL DEFAULT 'inactive',
          display_order INT NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE TABLE destination_settings (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          country_id BIGINT UNIQUE NOT NULL REFERENCES countries(id),
          staleness_days INT NOT NULL DEFAULT 180 CHECK (staleness_days > 0),
          academic_year_start_month SMALLINT NOT NULL DEFAULT 9 CHECK (academic_year_start_month BETWEEN 1 AND 12),
          intake_months SMALLINT[] NOT NULL DEFAULT '{1,5,9}',
          supported_english_tests english_test[] NOT NULL DEFAULT '{}',
          living_cost_guidance JSONB NOT NULL DEFAULT '{}',
          visa_guidance_url TEXT NULL,
          features JSONB NOT NULL DEFAULT '{}',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE TABLE feature_flags (
          key VARCHAR(100) PRIMARY KEY,
          enabled BOOLEAN NOT NULL DEFAULT false,
          rules JSONB NOT NULL DEFAULT '{}',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
        DROP TABLE IF EXISTS feature_flags, destination_settings, countries, currencies;
        DROP FUNCTION IF EXISTS forbid_update_delete(), set_updated_at();
        DROP TYPE IF EXISTS refund_status, payment_event_kind, payment_attempt_status, payment_provider, order_status,
          credit_reason, credit_type, moderation_status, real_interview_outcome, answer_verdict, readiness_band,
          evaluation_engine, evaluation_status, recording_status, session_end_reason, interview_mode, template_purpose, interview_format,
          source_match_type, source_content_kind, publisher_type, question_source_type, question_status, funding_source,
          study_level, interview_status, user_status, user_type, english_test, verification_status, record_status, country_status;
        SQL);
    }
};
