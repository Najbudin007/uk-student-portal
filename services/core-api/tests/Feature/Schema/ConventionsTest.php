<?php

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Pure join tables and framework tables that legitimately carry no timestamps. */
const TIMESTAMP_EXEMPT = [
    'migrations', 'question_source_interview_types', 'question_source_topics', 'interview_question_types', 'interview_template_sources',
    'model_has_permissions', 'model_has_roles', 'role_has_permissions',
    'jobs', 'job_batches', 'cache', 'cache_locks',
];

function publicColumns(): Collection
{
    return collect(DB::select(<<<'SQL'
        SELECT c.table_name, c.column_name, c.data_type, c.character_maximum_length
        FROM information_schema.columns c
        JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
        WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
          AND c.table_name NOT IN (SELECT inhrelid::regclass::text FROM pg_inherits)
    SQL));
}

it('stores every timestamp as timestamptz (rule 12)', function () {
    $naive = publicColumns()->where('data_type', 'timestamp without time zone')->map(fn ($c) => "{$c->table_name}.{$c->column_name}");
    expect($naive->values()->all())->toBe([]);
});

it('stores money as BIGINT minor units, never floats (rule 11)', function () {
    $cols = publicColumns();
    $badMoney = $cols->filter(fn ($c) => str_ends_with($c->column_name, '_minor') && $c->data_type !== 'bigint');
    $floats = $cols->whereIn('data_type', ['real', 'double precision']);
    expect($badMoney->map(fn ($c) => "{$c->table_name}.{$c->column_name}")->values()->all())->toBe([])
        ->and($floats->map(fn ($c) => "{$c->table_name}.{$c->column_name}")->values()->all())->toBe([]);
});

it('gives every non-join table created_at and updated_at', function () {
    $byTable = publicColumns()->groupBy('table_name');
    $missing = $byTable->keys()->reject(fn ($t) => in_array($t, TIMESTAMP_EXEMPT, true))
        ->filter(fn ($t) => $byTable[$t]->whereIn('column_name', ['created_at', 'updated_at'])->count() !== 2);
    expect($missing->values()->all())->toBe([]);
});

it('uses 26-character public ids', function () {
    $bad = publicColumns()->where('column_name', 'public_id')
        ->filter(fn ($c) => $c->data_type !== 'character' || (int) $c->character_maximum_length !== 26);
    expect($bad->values()->all())->toBe([]);
});

it('never stores a student password', function () {
    expectDbRejects(fn () => DB::table('users')->insert([
        'public_id' => str_repeat('A', 26), 'type' => 'student', 'phone_e164' => '+9779800000099', 'password_hash' => 'secret',
        'first_name' => 'A', 'last_name' => 'B', 'terms_accepted_at' => now(), 'privacy_version' => '1',
    ]), 'users_students_have_no_password');
});

it('keeps the default and active rubric weights summing to 1', function () {
    $criteria = json_decode(DB::table('evaluation_rubrics')->where(['code' => 'uk_credibility', 'is_active' => true])->value('criteria'), true);
    expect(round(array_sum(array_column($criteria, 'weight')), 6))->toBe(1.0)
        ->and(array_column($criteria, 'key'))->toContain('communication');
});

it('makes GB the only active country (rule 8)', function () {
    expect(DB::table('countries')->where('status', 'active')->pluck('iso2')->all())->toBe(['GB']);
});
