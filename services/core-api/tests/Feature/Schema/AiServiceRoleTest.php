<?php

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/** Rule 1, enforced by Postgres grants (migration 000006). */
beforeEach(function () {
    expect(DB::selectOne("SELECT 1 AS ok FROM pg_roles WHERE rolname = 'ai_service'"))
        ->not->toBeNull('Create the ai_service role first (infra/docker/postgres/init.sql).');
    config(['database.connections.pgsql_ai.database' => config('database.connections.pgsql.database')]);
});

it('can read interview content', function () {
    // Seeded rows sit in the test transaction, invisible to this second connection; the point is no permission error.
    expect(fn () => DB::connection('pgsql_ai')->table('interview_questions')->count())->not->toThrow(Throwable::class);
});

it('cannot read student identity, profiles, payments or credits', function (string $table) {
    expect(fn () => DB::connection('pgsql_ai')->table($table)->count())->toThrow(QueryException::class, 'permission denied');
})->with(['users', 'application_profiles', 'consents', 'orders', 'payment_attempts', 'credit_ledger', 'credit_balances', 'free_demo_claims', 'audit_logs']);

it('cannot write core tables', function () {
    expect(fn () => DB::connection('pgsql_ai')->table('interview_sessions')->update(['status' => 'evaluated']))
        ->toThrow(QueryException::class, 'permission denied');
});

it('can write its own tables', function () {
    $ai = DB::connection('pgsql_ai');
    $ai->beginTransaction();
    $ai->table('ai_usage_logs')->insert(['feature' => 'test', 'model' => 'm', 'status' => 'ok']);
    expect($ai->table('ai_usage_logs')->where('feature', 'test')->count())->toBe(1);
    $ai->rollBack();
});
