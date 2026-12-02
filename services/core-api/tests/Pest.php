<?php

use App\Auth\TokenService;
use App\Models\User;
use Firebase\JWT\JWT;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->beforeEach(fn () => $this->seed())
    ->in('Feature');

/** Run $fn and assert the database rejects it. Uses a savepoint so the test transaction survives. */
function expectDbRejects(callable $fn, string $messageContains = ''): void
{
    DB::beginTransaction();
    try {
        $fn();
        DB::rollBack();
        test()->fail('Expected the database to reject this write, but it succeeded.');
    } catch (QueryException $e) {
        DB::rollBack();
        expect($e->getMessage())->toContain($messageContains);
    }
}

function makeStudent(string $phone = '+9779800000001'): int
{
    return DB::table('users')->insertGetId([
        'public_id' => (string) Str::ulid(), 'type' => 'student', 'phone_e164' => $phone, 'phone_verified_at' => now(),
        'first_name' => 'Asha', 'last_name' => 'Gurung', 'status' => 'active', 'terms_accepted_at' => now(), 'privacy_version' => '2026-11',
    ]);
}

function makeStaff(string $email = 'content@example.test'): int
{
    return DB::table('users')->insertGetId([
        'public_id' => (string) Str::ulid(), 'type' => 'staff', 'email' => $email, 'password_hash' => 'x',
        'first_name' => 'Staff', 'last_name' => 'User', 'status' => 'active', 'terms_accepted_at' => now(), 'privacy_version' => '2026-11',
    ]);
}

/** @param array<string, mixed> $overrides */
function ledger(int $userId, int $delta, string $reason, array $overrides = []): int
{
    return DB::table('credit_ledger')->insertGetId($overrides + [
        'public_id' => (string) Str::ulid(), 'user_id' => $userId, 'credit_type' => $reason === 'free_demo' ? 'demo' : 'interview', 'delta' => $delta,
        'reason' => $reason, 'idempotency_key' => $reason.':'.Str::random(12),
    ]);
}

function balance(int $userId, string $type = 'interview'): int
{
    return (int) DB::table('credit_balances')->where(['user_id' => $userId, 'credit_type' => $type])->value('balance');
}

function makeProfile(int $userId): int
{
    return DB::table('application_profiles')->insertGetId([
        'public_id' => (string) Str::ulid(), 'user_id' => $userId, 'study_level' => 'postgraduate',
        'university_name' => 'University of Lincoln', 'course_name' => 'MSc Data Science', 'city' => 'Lincoln',
        'intake_year' => 2027, 'intake_month' => 9, 'currency' => 'GBP', 'tuition_minor' => 1_750_000, 'funding_source' => 'family',
        'sponsor_relation' => 'father', 'previous_qualification' => 'BSc CSIT', 'previous_institution' => 'Tribhuvan University',
        'completed_year' => 2025, 'career_goal' => 'Data analyst in Kathmandu', 'previous_refusals' => false,
        'family_in_uk' => false, 'plans_dependants' => false,
    ]);
}

function makeSession(int $userId, string $mode = 'real_conditions', string $status = 'in_progress', string $template = 'general-pre-cas-recorded'): int
{
    $template = DB::table('interview_templates')->where('key', $template)->first();

    return DB::table('interview_sessions')->insertGetId([
        'public_id' => (string) Str::ulid(), 'user_id' => $userId, 'application_profile_id' => makeProfile($userId),
        'interview_type_id' => $template->interview_type_id, 'template_id' => $template->id, 'template_snapshot' => '{}',
        'context_snapshot' => '{}', 'format' => $template->format, 'mode' => $mode, 'status' => $status, 'seed' => 'test-seed',
    ]);
}

function makeSessionQuestion(int $sessionId, int $position = 1): int
{
    $q = DB::table('interview_questions')->where('key', 'why-this-course')->first();

    return DB::table('interview_session_questions')->insertGetId([
        'session_id' => $sessionId, 'position' => $position, 'question_id' => $q->id, 'question_version_id' => $q->current_version_id,
        'topic_id' => $q->topic_id, 'text_shown' => 'Why did you choose this course?',
    ]);
}

/** @param array<string, mixed> $overrides */
function makeAnswer(int $sessionQuestionId, int $attempt = 1, array $overrides = []): int
{
    return DB::table('interview_answers')->insertGetId($overrides + [
        'public_id' => (string) Str::ulid(), 'session_question_id' => $sessionQuestionId, 'attempt_no' => $attempt,
    ]);
}

function endSession(int $sessionId): void
{
    DB::table('interview_sessions')->where('id', $sessionId)->update(['status' => 'evaluated', 'ended_at' => now(), 'end_reason' => 'completed']);
}

/** Stand-in for Google's signing keys: serves a local RSA public key as the JWKS. Returns the private key (PEM). */
function fakeGoogleKeys(string $clientId = 'test-client.apps.googleusercontent.com'): string
{
    config(['services.google.client_id' => $clientId]);
    $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
    openssl_pkey_export($key, $pem);
    $d = openssl_pkey_get_details($key)['rsa'];
    $b64 = fn (string $v) => rtrim(strtr(base64_encode($v), '+/', '-_'), '=');
    Http::fake(['www.googleapis.com/*' => Http::response(['keys' => [
        ['kty' => 'RSA', 'alg' => 'RS256', 'use' => 'sig', 'kid' => 'k1', 'n' => $b64($d['n']), 'e' => $b64($d['e'])],
    ]])]);

    return $pem;
}

function signedGoogleToken(string $pem, array $claims = []): string
{
    return JWT::encode($claims + [
        'iss' => 'https://accounts.google.com', 'aud' => config('services.google.client_id'), 'sub' => 'google-sub-1',
        'email' => 'asha@gmail.com', 'email_verified' => true, 'given_name' => 'Asha', 'family_name' => 'Gurung',
        'nonce' => 'nonce-0123456789abcdef', 'iat' => time(), 'exp' => time() + 3600,
    ], $pem, 'RS256', 'k1');
}

/** Phone sign-up through the API; returns the token bundle. */
function phoneStudent(string $phone = '+9779800000001'): array
{
    $c = test()->postJson('/api/v1/auth/otp/request', ['phone' => $phone])->json('data.challenge_id');
    $v = test()->postJson('/api/v1/auth/otp/verify', ['challenge_id' => $c, 'code' => '000000'])->json('data');
    if (! $v['is_new_user']) {
        return $v['tokens'];
    }

    return test()->postJson('/api/v1/auth/signup/complete', ['signup_token' => $v['signup_token'], 'first_name' => 'Asha', 'last_name' => 'Gurung',
        'country_iso2' => 'NP', 'accept_terms' => true, 'accept_ai_processing' => true])->json('data.tokens');
}

/* ---------- interview pipeline helpers (Phases 2-6) ---------- */

/** Bearer token for a student (ability 'student'), as the BFF would hold it. */
function tokenFor(int $userId): string
{
    return app(TokenService::class)->issue(User::findOrFail($userId))['access_token'];
}

/** A staff member with MFA done and the given admin roles; returns [id, token]. */
function staffWithToken(array $roles, string $email = 'reviewer@example.test'): array
{
    $u = User::query()->forceCreate(['public_id' => (string) Str::ulid(), 'type' => 'staff', 'status' => 'active', 'email' => $email,
        'password_hash' => 'x', 'first_name' => 'Rita', 'last_name' => 'Reviewer', 'mfa_enabled_at' => now(), 'terms_accepted_at' => now(), 'privacy_version' => '2026-11']);
    foreach ($roles as $r) {
        $u->assignRole(Role::findByName($r, 'admin'));
    }

    return [$u->id, $u->createToken('staff-test', ['admin'], now()->addHour())->plainTextToken];
}

function grantFreeDemo(int $userId): void
{
    ledger($userId, 1, 'free_demo', ['credit_type' => 'demo', 'idempotency_key' => "free_demo:user:{$userId}"]);
}

function grantInterviewCredit(int $userId, int $n = 1): void
{
    ledger($userId, $n, 'admin_adjustment', ['adjusted_by' => makeStaff('granter'.Str::random(5).'@example.test'), 'note' => 'test grant', 'expires_at' => now()->addYear()]);
}

/**
 * Make the seeded bank usable, the way staff would in admin: verify every source that has what verification needs,
 * approve every question a verified source now covers, and publish the general and demo templates.
 */
function approveContent(): void
{
    $staff = makeStaff('content'.Str::random(6).'@example.test');
    foreach (DB::table('question_sources')->get() as $s) {
        $ok = $s->source_type === 'platform_generated_practice'
            || (in_array($s->source_type, ['official_published_guidance', 'university_practice_question'], true) && $s->source_url && $s->publisher_name)
            || (in_array($s->source_type, ['student_reported', 'counsellor_contributed'], true) && $s->reported_period);
        if ($ok) {
            DB::table('question_sources')->where('id', $s->id)->update(['verification_status' => 'verified', 'verified_at' => now(), 'verified_by' => $staff]);
        }
    }
    DB::statement('SET CONSTRAINTS ALL IMMEDIATE');
    foreach (DB::table('interview_questions')->pluck('id') as $qid) {
        $covered = ! DB::table('interview_question_types as qt')->where('qt.question_id', $qid)
            ->whereNotExists(fn ($e) => $e->from('question_source_links as l')->join('question_source_interview_types as sit', 'sit.source_id', '=', 'l.source_id')
                ->join('question_sources as s', 's.id', '=', 'l.source_id')->whereColumn('l.question_id', 'qt.question_id')
                ->whereColumn('sit.interview_type_id', 'qt.interview_type_id')->where('s.verification_status', 'verified'))->exists();
        if ($covered) {
            DB::table('interview_questions')->where('id', $qid)->update(['status' => 'approved', 'reviewed_by' => $staff, 'reviewed_at' => now()]);
        }
    }
    DB::table('interview_templates')->whereNull('university_id')->update(['status' => 'published']);
}
