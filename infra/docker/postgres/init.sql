-- Runs once when the Postgres volume is created (compose.yaml).
-- ai_service: read-only on core tables, write on AI-owned tables (rule 1). Grants are applied by the
-- core-api migration 2026_11_30_000006 (or `php artisan db:grant-ai-role`).
CREATE ROLE ai_service LOGIN PASSWORD 'ai_service';
GRANT CONNECT ON DATABASE interviewready TO ai_service;
CREATE DATABASE interviewready_test OWNER interviewready;
GRANT CONNECT ON DATABASE interviewready_test TO ai_service;
\connect interviewready_test
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gist;
\connect interviewready
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gist;
