<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Consultancy portal, apps/partner (docs/spec/11 §3, §8; docs/spec/15 §6). Billing is out of scope until pack prices
 * (D-5) and VAT details are decided.
 *
 * - Partner users (users.type = 'consultancy_user') belong to a consultancy through consultancy_members with one of
 *   three roles. They join only by invite (consultancy_team_invites), never by self sign-up.
 * - Tokens carry the active consultancy (refresh_tokens.consultancy_id, ability "cid:{id}").
 * - Row-level security on the tenant-owned tables as defence in depth: when a partner request sets
 *   app.consultancy_id, rows of other consultancies are invisible even if a query forgets its tenant filter. Requests
 *   that don't set it (students, staff, jobs) are unaffected. Superusers bypass RLS, so production must connect as a
 *   non-superuser role without BYPASSRLS.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        CREATE TYPE partner_role AS ENUM ('consultancy_owner','consultancy_counsellor','consultancy_viewer');
        CREATE TYPE member_status AS ENUM ('active','removed');

        CREATE TABLE consultancy_members (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          consultancy_id BIGINT NOT NULL REFERENCES consultancies(id),
          user_id BIGINT NOT NULL REFERENCES users(id),
          role partner_role NOT NULL,
          status member_status NOT NULL DEFAULT 'active',
          removed_at TIMESTAMPTZ NULL,
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CONSTRAINT removed_has_time CHECK ((status = 'removed') = (removed_at IS NOT NULL))
        );
        CREATE UNIQUE INDEX consultancy_members_one_active ON consultancy_members (consultancy_id, user_id) WHERE status = 'active';
        CREATE INDEX consultancy_members_by_user ON consultancy_members (user_id) WHERE status = 'active';
        CREATE TRIGGER consultancy_members_updated_at BEFORE UPDATE ON consultancy_members FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        CREATE TABLE consultancy_team_invites (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          consultancy_id BIGINT NOT NULL REFERENCES consultancies(id),
          email VARCHAR(191) NOT NULL,
          role partner_role NOT NULL,
          token_hash CHAR(64) UNIQUE NOT NULL,          -- sha256 of the emailed token; the token itself is never stored
          expires_at TIMESTAMPTZ NOT NULL,
          accepted_at TIMESTAMPTZ NULL,
          accepted_user_id BIGINT NULL REFERENCES users(id),
          revoked_at TIMESTAMPTZ NULL,
          invited_by BIGINT NULL REFERENCES users(id),
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CONSTRAINT accepted_or_revoked CHECK (accepted_at IS NULL OR revoked_at IS NULL)
        );
        CREATE INDEX consultancy_team_invites_open ON consultancy_team_invites (consultancy_id) WHERE accepted_at IS NULL AND revoked_at IS NULL;
        CREATE TRIGGER consultancy_team_invites_updated_at BEFORE UPDATE ON consultancy_team_invites FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        -- Counsellors see only the students assigned to them (11 §3.1).
        ALTER TABLE student_consultancy_links ADD COLUMN assigned_member_id BIGINT NULL REFERENCES consultancy_members(id);

        -- Notes written by the consultancy about a student it can see. Private to that consultancy; included in the
        -- student's own data export (it is personal data about them).
        CREATE TABLE counsellor_notes (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          consultancy_id BIGINT NOT NULL REFERENCES consultancies(id),
          student_id BIGINT NOT NULL REFERENCES users(id),
          session_id BIGINT NULL REFERENCES interview_sessions(id),
          author_id BIGINT NOT NULL REFERENCES users(id),
          body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          deleted_at TIMESTAMPTZ NULL
        );
        CREATE INDEX counsellor_notes_by_student ON counsellor_notes (consultancy_id, student_id, created_at DESC) WHERE deleted_at IS NULL;
        CREATE TRIGGER counsellor_notes_updated_at BEFORE UPDATE ON counsellor_notes FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        -- D-11 branding: logo shown to the consultancy's students as "In partnership with …".
        ALTER TABLE consultancies ADD COLUMN logo_path VARCHAR(300) NULL;

        -- Partner tokens: own audience, bound to one consultancy.
        ALTER TABLE refresh_tokens DROP CONSTRAINT IF EXISTS refresh_tokens_audience_check;
        ALTER TABLE refresh_tokens ADD CONSTRAINT refresh_tokens_audience_check CHECK (audience IN ('student','admin','partner'));
        ALTER TABLE refresh_tokens ADD COLUMN consultancy_id BIGINT NULL REFERENCES consultancies(id);
        ALTER TABLE refresh_tokens ADD CONSTRAINT partner_token_has_consultancy CHECK ((audience = 'partner') = (consultancy_id IS NOT NULL));

        -- Partner users sign in with email + password + mandatory TOTP, like staff.
        ALTER TABLE users DROP CONSTRAINT users_mfa_only_staff;
        ALTER TABLE users ADD CONSTRAINT users_mfa_only_staff CHECK (type IN ('staff','consultancy_user') OR mfa_secret_encrypted IS NULL);
        ALTER TABLE users ADD CONSTRAINT users_partner_need_email CHECK (type <> 'consultancy_user' OR email IS NOT NULL);

        -- ---------- Row-level security (defence in depth, 11 §3 layer 3) ----------
        CREATE OR REPLACE FUNCTION current_consultancy_id() RETURNS BIGINT LANGUAGE sql STABLE AS
          $$ SELECT NULLIF(current_setting('app.consultancy_id', true), '')::bigint $$;
        SQL);

        foreach (['consultancy_members', 'consultancy_team_invites', 'counsellor_notes', 'student_consultancy_links'] as $t) {
            DB::unprepared(<<<SQL
            ALTER TABLE {$t} ENABLE ROW LEVEL SECURITY;
            ALTER TABLE {$t} FORCE ROW LEVEL SECURITY;
            CREATE POLICY tenant_isolation ON {$t}
              USING (current_consultancy_id() IS NULL OR consultancy_id = current_consultancy_id())
              WITH CHECK (current_consultancy_id() IS NULL OR consultancy_id = current_consultancy_id());
            SQL);
        }
    }

    public function down(): void
    {
        foreach (['consultancy_members', 'consultancy_team_invites', 'counsellor_notes', 'student_consultancy_links'] as $t) {
            DB::unprepared("DROP POLICY IF EXISTS tenant_isolation ON {$t}; ALTER TABLE {$t} NO FORCE ROW LEVEL SECURITY; ALTER TABLE {$t} DISABLE ROW LEVEL SECURITY;");
        }
        DB::unprepared(<<<'SQL'
        DROP FUNCTION IF EXISTS current_consultancy_id();
        ALTER TABLE users DROP CONSTRAINT IF EXISTS users_partner_need_email;
        ALTER TABLE users DROP CONSTRAINT users_mfa_only_staff;
        ALTER TABLE users ADD CONSTRAINT users_mfa_only_staff CHECK (type = 'staff' OR mfa_secret_encrypted IS NULL);
        ALTER TABLE refresh_tokens DROP CONSTRAINT IF EXISTS partner_token_has_consultancy;
        ALTER TABLE refresh_tokens DROP COLUMN IF EXISTS consultancy_id;
        ALTER TABLE refresh_tokens DROP CONSTRAINT IF EXISTS refresh_tokens_audience_check;
        ALTER TABLE refresh_tokens ADD CONSTRAINT refresh_tokens_audience_check CHECK (audience IN ('student','admin'));
        ALTER TABLE consultancies DROP COLUMN IF EXISTS logo_path;
        DROP TABLE IF EXISTS counsellor_notes;
        ALTER TABLE student_consultancy_links DROP COLUMN IF EXISTS assigned_member_id;
        DROP TABLE IF EXISTS consultancy_team_invites;
        DROP TABLE IF EXISTS consultancy_members;
        DROP TYPE IF EXISTS member_status;
        DROP TYPE IF EXISTS partner_role;
        SQL);
    }
};
