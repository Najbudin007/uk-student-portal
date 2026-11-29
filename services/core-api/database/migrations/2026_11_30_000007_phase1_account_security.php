<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Phase 1 account security (docs/spec/03 §5, 04 §3.5):
 * - refresh tokens know their audience (student / admin); admin sessions are capped at 8 hours
 * - staff MFA sign-in challenges (TOTP), with replay protection
 * - short re-authentication grants for sensitive student actions (phone change, Google unlink, export, deletion)
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        ALTER TABLE refresh_tokens ADD COLUMN audience VARCHAR(16) NOT NULL DEFAULT 'student' CHECK (audience IN ('student','admin'));

        -- Last accepted TOTP time step, so a code can't be used twice (replay).
        ALTER TABLE users ADD COLUMN mfa_last_timestep BIGINT NULL;
        ALTER TABLE users ADD CONSTRAINT users_mfa_only_staff CHECK (type = 'staff' OR mfa_secret_encrypted IS NULL);

        -- Step 2 of staff sign-in: password accepted, authenticator code pending. 'enrol' carries a new secret.
        CREATE TABLE mfa_challenges (
          token_hash CHAR(64) PRIMARY KEY,
          user_id BIGINT NOT NULL REFERENCES users(id),
          purpose VARCHAR(8) NOT NULL CHECK (purpose IN ('verify','enrol')),
          secret_encrypted TEXT NULL,
          attempts SMALLINT NOT NULL DEFAULT 0,
          expires_at TIMESTAMPTZ NOT NULL,
          consumed_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CHECK (purpose <> 'enrol' OR secret_encrypted IS NOT NULL)
        );

        -- Proof of a fresh OTP or Google re-auth, valid 5 minutes, single use (docs/spec/03 §5 "Sensitive actions").
        CREATE TABLE reauth_grants (
          token_hash CHAR(64) PRIMARY KEY,
          user_id BIGINT NOT NULL REFERENCES users(id),
          method VARCHAR(8) NOT NULL CHECK (method IN ('otp','google')),
          expires_at TIMESTAMPTZ NOT NULL,
          consumed_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX reauth_grants_user ON reauth_grants (user_id, expires_at);
        SQL);

        // Grants for the AI role are unaffected (it can't see any of these tables).
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
        DROP TABLE IF EXISTS reauth_grants, mfa_challenges;
        ALTER TABLE users DROP CONSTRAINT IF EXISTS users_mfa_only_staff;
        ALTER TABLE users DROP COLUMN IF EXISTS mfa_last_timestep;
        ALTER TABLE refresh_tokens DROP COLUMN IF EXISTS audience;
        SQL);
    }
};
