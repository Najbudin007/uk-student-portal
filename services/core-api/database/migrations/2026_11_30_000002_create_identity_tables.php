<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Identity, consent and audit (docs/spec/02 §3, 04 §3, 12 §5.1).
 * Students have no password (CHECK). Staff use email + password + MFA.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        CREATE TABLE users (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          type user_type NOT NULL,
          phone_e164 VARCHAR(16) NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
          phone_verified_at TIMESTAMPTZ NULL,
          email CITEXT NULL,
          email_verified_at TIMESTAMPTZ NULL,
          password_hash TEXT NULL,
          first_name VARCHAR(100) NOT NULL,
          last_name VARCHAR(100) NOT NULL,
          country_id BIGINT NULL REFERENCES countries(id),
          timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
          locale VARCHAR(10) NOT NULL DEFAULT 'en',
          status user_status NOT NULL DEFAULT 'pending',
          mfa_secret_encrypted TEXT NULL,
          mfa_enabled_at TIMESTAMPTZ NULL,
          last_login_at TIMESTAMPTZ NULL,
          marketing_opt_in BOOLEAN NOT NULL DEFAULT false,
          terms_accepted_at TIMESTAMPTZ NOT NULL,
          privacy_version VARCHAR(16) NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL,
          CONSTRAINT users_contact_required CHECK (phone_e164 IS NOT NULL OR email IS NOT NULL),
          CONSTRAINT users_students_have_no_password CHECK (type <> 'student' OR password_hash IS NULL),
          CONSTRAINT users_staff_need_email CHECK (type <> 'staff' OR email IS NOT NULL)
        );
        CREATE UNIQUE INDEX users_phone_uniq ON users (phone_e164) WHERE phone_e164 IS NOT NULL AND deleted_at IS NULL;
        CREATE UNIQUE INDEX users_email_uniq ON users (email) WHERE email IS NOT NULL AND deleted_at IS NULL;
        CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        CREATE TABLE otp_challenges (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          phone_e164 VARCHAR(16) NOT NULL,
          purpose VARCHAR(16) NOT NULL CHECK (purpose IN ('login','link_phone','change_phone','reauth')),
          user_id BIGINT NULL REFERENCES users(id),
          code_hmac CHAR(64) NOT NULL,
          channel VARCHAR(16) NOT NULL CHECK (channel IN ('sms','whatsapp')),
          provider VARCHAR(32) NOT NULL,
          provider_ref VARCHAR(191) NULL,
          delivery_status VARCHAR(16) NULL,
          attempts SMALLINT NOT NULL DEFAULT 0,
          send_count SMALLINT NOT NULL DEFAULT 1,
          ip INET NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          consumed_at TIMESTAMPTZ NULL,
          locked_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX otp_challenges_phone_recent ON otp_challenges (phone_e164, created_at DESC);

        CREATE TABLE signup_tokens (
          token_hash CHAR(64) PRIMARY KEY,
          phone_e164 VARCHAR(16) NULL,
          google_sub VARCHAR(191) NULL,
          prefill JSONB NOT NULL DEFAULT '{}',
          expires_at TIMESTAMPTZ NOT NULL,
          consumed_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CHECK (phone_e164 IS NOT NULL OR google_sub IS NOT NULL)
        );

        CREATE TABLE social_accounts (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id BIGINT NOT NULL REFERENCES users(id),
          provider VARCHAR(32) NOT NULL CHECK (provider IN ('google','apple')),
          provider_user_id VARCHAR(191) NOT NULL,
          email CITEXT NULL,
          linked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (provider, provider_user_id)
        );

        CREATE TABLE refresh_tokens (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id BIGINT NOT NULL REFERENCES users(id),
          family_id CHAR(26) NOT NULL,
          token_hash CHAR(64) UNIQUE NOT NULL,
          device_name VARCHAR(100) NULL,
          ip INET NULL,
          user_agent TEXT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          revoked_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX refresh_tokens_user ON refresh_tokens (user_id) WHERE revoked_at IS NULL;

        CREATE TABLE password_reset_tokens (   -- staff only
          email CITEXT PRIMARY KEY,
          token_hash CHAR(64) NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        -- Partitioned monthly; a default partition catches everything until the partition job (Phase 7) runs.
        CREATE TABLE login_attempts (
          id BIGSERIAL,
          method VARCHAR(16) NOT NULL CHECK (method IN ('otp','google','password','mfa')),
          identifier_hash CHAR(64) NOT NULL,
          ip INET NULL,
          succeeded BOOLEAN NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (id, created_at)
        ) PARTITION BY RANGE (created_at);
        CREATE TABLE login_attempts_default PARTITION OF login_attempts DEFAULT;

        CREATE TABLE consents (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id BIGINT NOT NULL REFERENCES users(id),
          type VARCHAR(64) NOT NULL CHECK (type IN ('terms','privacy','marketing','ai_processing','recording','session_review')),
          version VARCHAR(16) NOT NULL,
          granted BOOLEAN NOT NULL,
          subject_type VARCHAR(64) NULL,     -- e.g. 'interview_session' for recording / session_review
          subject_id BIGINT NULL,
          ip INET NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX consents_user_type ON consents (user_id, type, created_at DESC);
        CREATE TRIGGER consents_append_only BEFORE UPDATE OR DELETE ON consents FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

        CREATE TABLE audit_logs (
          id BIGSERIAL,
          actor_id BIGINT NULL,
          actor_type VARCHAR(32) NOT NULL,          -- 'student','staff','system','ai_service'
          action VARCHAR(100) NOT NULL,             -- e.g. 'credit.adjust', 'question.approve'
          subject_type VARCHAR(100) NULL,
          subject_id BIGINT NULL,
          reason TEXT NULL,
          before JSONB NULL,
          after JSONB NULL,
          ip INET NULL,
          user_agent TEXT NULL,
          request_id VARCHAR(64) NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (id, created_at)
        ) PARTITION BY RANGE (created_at);
        CREATE TABLE audit_logs_default PARTITION OF audit_logs DEFAULT;
        CREATE INDEX audit_logs_subject ON audit_logs (subject_type, subject_id);
        CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs_default FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

        CREATE TABLE failed_jobs (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          uuid VARCHAR(255) UNIQUE NOT NULL,
          connection TEXT NOT NULL,
          queue TEXT NOT NULL,
          payload TEXT NOT NULL,
          exception TEXT NOT NULL,
          failed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE IF EXISTS failed_jobs, audit_logs, consents, login_attempts, password_reset_tokens, refresh_tokens, social_accounts, signup_tokens, otp_challenges, users');
    }
};
