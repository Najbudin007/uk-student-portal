<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Re-apply the AI service grants (rule 1) after the ai_service role is created by infra.
Artisan::command('db:grant-ai-role', function () {
    (require database_path('migrations/2026_11_30_000006_grant_ai_service_role.php'))->up();
    $this->info('Grants applied (or skipped: ai_service role not found).');
})->purpose('Grant the AI service its read-only and AI-table write access');

// GDPR erasure 30 days after an account is deleted (docs/spec/02 §13).
Schedule::command('users:erase-deleted')->dailyAt('02:30')->withoutOverlapping();

// Recording retention (M-4) and payment reconciliation (12 §10.2).
Schedule::command('recordings:expire')->everyFifteenMinutes()->withoutOverlapping();
Schedule::command('payments:reconcile')->everyFiveMinutes()->withoutOverlapping();
