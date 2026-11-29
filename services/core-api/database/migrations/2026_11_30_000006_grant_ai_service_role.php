<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Rule 1: the AI service reads what it needs and writes only AI-owned tables. It never sees users, application
 * profiles (it gets the session's context snapshot instead), payments or credits.
 * The role itself is created by infra (infra/docker/postgres/init.sql, or the cloud DB setup); if it doesn't exist
 * yet, this migration does nothing and can be re-applied with `php artisan db:grant-ai-role`.
 */
return new class extends Migration
{
    public const READ = [
        'interview_types', 'interview_topics', 'interview_questions', 'interview_question_versions', 'interview_question_types',
        'interview_templates', 'interview_template_slots', 'interview_sessions', 'interview_session_questions',
        'interview_answers', 'evaluation_rubrics', 'ai_prompts', 'countries', 'destination_settings', 'currencies',
    ];

    public const WRITE = ['interview_answer_transcripts', 'interview_evaluations', 'interview_answer_feedback', 'ai_usage_logs', 'ai_usage_logs_default'];

    public function up(): void
    {
        if (! DB::selectOne("SELECT 1 AS ok FROM pg_roles WHERE rolname = 'ai_service'")) {
            return;
        }
        $read = implode(', ', self::READ);
        $write = implode(', ', self::WRITE);
        DB::unprepared(<<<SQL
        REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ai_service;
        GRANT USAGE ON SCHEMA public TO ai_service;
        GRANT SELECT ON {$read} TO ai_service;
        GRANT SELECT, INSERT, UPDATE ON {$write} TO ai_service;
        GRANT USAGE ON SEQUENCE ai_usage_logs_id_seq TO ai_service;
        SQL);
    }

    public function down(): void
    {
        if (DB::selectOne("SELECT 1 AS ok FROM pg_roles WHERE rolname = 'ai_service'")) {
            DB::unprepared('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ai_service; REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ai_service;');
        }
    }
};
