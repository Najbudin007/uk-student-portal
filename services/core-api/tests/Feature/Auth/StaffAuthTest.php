<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use PragmaRX\Google2FA\Google2FA;
use Spatie\Permission\Models\Role;

const STAFF_EMAIL = 'content@example.test';
const STAFF_PASSWORD = 'correct horse battery staple';

function staffUser(array $roles = ['content_manager']): User
{
    $u = User::query()->forceCreate(['public_id' => (string) Str::ulid(), 'type' => 'staff', 'status' => 'active', 'email' => STAFF_EMAIL,
        'email_verified_at' => now(), 'password_hash' => Hash::make(STAFF_PASSWORD), 'first_name' => 'Sita', 'last_name' => 'Rai',
        'terms_accepted_at' => now(), 'privacy_version' => '1']);
    foreach ($roles as $r) {
        $u->assignRole(Role::findByName($r, 'admin'));
    }

    return $u;
}

function staffLogin(string $password = STAFF_PASSWORD, string $email = STAFF_EMAIL): TestResponse
{
    return test()->postJson('/api/v1/admin/auth/login', ['email' => $email, 'password' => $password]);
}

/** A valid code for a time step after the given one (codes can't be reused within a step). */
function totp(string $secret, int $stepOffset = 0): string
{
    $g = new Google2FA;

    return $g->oathTotp($secret, $g->getTimestamp() + $stepOffset);
}

/** Enrol and sign in once; returns [secret, tokens]. */
function enrolledStaff(): array
{
    staffUser();
    $step1 = staffLogin()->json('data');
    $tokens = test()->postJson('/api/v1/admin/auth/mfa', ['mfa_token' => $step1['mfa_token'], 'code' => totp($step1['secret'])])->json('data.tokens');

    return [$step1['secret'], $tokens];
}

it('makes a new staff member enrol an authenticator, then signs them in', function () {
    staffUser();
    $step1 = staffLogin()->assertOk()->json('data');
    expect($step1['mfa'])->toBe('enrol')->and($step1['secret'])->toHaveLength(32)
        ->and($step1['otpauth_url'])->toStartWith('otpauth://totp/');

    $res = $this->postJson('/api/v1/admin/auth/mfa', ['mfa_token' => $step1['mfa_token'], 'code' => totp($step1['secret'])])->assertOk();
    $user = DB::table('users')->where('email', STAFF_EMAIL)->first();
    expect($res->json('data.user.roles'))->toBe(['content_manager'])
        ->and($res->json('data.user.permissions'))->toContain('interview_content.manage', 'question_sources.verify')
        ->and($user->mfa_enabled_at)->not->toBeNull()
        ->and($user->mfa_secret_encrypted)->not->toContain($step1['secret'])   // encrypted at rest
        ->and(DB::table('audit_logs')->where('action', 'staff.mfa_enrolled')->count())->toBe(1);
});

it('asks an enrolled staff member for a code and rejects a replayed one', function () {
    [$secret] = enrolledStaff();
    $step1 = staffLogin()->json('data');
    expect($step1)->toBe(['mfa' => 'verify', 'mfa_token' => $step1['mfa_token']]);

    // The code from the enrolment step is in the same time step: replay.
    $this->postJson('/api/v1/admin/auth/mfa', ['mfa_token' => $step1['mfa_token'], 'code' => totp($secret)])
        ->assertStatus(422)->assertJsonPath('error.code', 'mfa_invalid');
    $this->postJson('/api/v1/admin/auth/mfa', ['mfa_token' => $step1['mfa_token'], 'code' => totp($secret, 1)])->assertOk();
});

it('gives the same answer for a wrong password and an unknown email, and locks after 5 failures', function () {
    staffUser();
    $wrong = staffLogin('wrong password')->assertStatus(401)->json('error');
    $unknown = staffLogin(STAFF_PASSWORD, 'nobody@example.test')->assertStatus(401)->json('error');
    expect($wrong['code'])->toBe('invalid_credentials')->and($unknown['message'])->toBe($wrong['message']);
    for ($i = 0; $i < 4; $i++) {
        staffLogin('wrong password');
    }
    staffLogin()->assertStatus(423)->assertJsonPath('error.code', 'account_locked');
});

it('locks an MFA step after 5 wrong codes', function () {
    staffUser();
    $t = staffLogin()->json('data.mfa_token');
    foreach ([4, 3, 2, 1, 0] as $left) {
        $this->postJson('/api/v1/admin/auth/mfa', ['mfa_token' => $t, 'code' => '000000'])->assertJsonPath('error.details.attempts_remaining', $left);
    }
    $this->postJson('/api/v1/admin/auth/mfa', ['mfa_token' => $t, 'code' => '123456'])->assertStatus(423);
});

it('never lets a student sign in as staff', function () {
    DB::table('users')->insert(['public_id' => str_repeat('S', 26), 'type' => 'student', 'phone_e164' => '+9779800000001', 'email' => 'student@example.test',
        'first_name' => 'A', 'last_name' => 'B', 'status' => 'active', 'terms_accepted_at' => now(), 'privacy_version' => '1']);
    staffLogin('anything at all', 'student@example.test')->assertStatus(401);
});

it('keeps staff and student tokens apart', function () {
    [, $staff] = enrolledStaff();
    $this->withToken($staff['access_token'])->getJson('/api/v1/admin/me')->assertOk()->assertJsonPath('data.email', STAFF_EMAIL);
    $this->withToken($staff['access_token'])->getJson('/api/v1/me')->assertForbidden();
    app('auth')->forgetGuards();

    $c = $this->postJson('/api/v1/auth/otp/request', ['phone' => '+9779800000001'])->json('data.challenge_id');
    $t = $this->postJson('/api/v1/auth/otp/verify', ['challenge_id' => $c, 'code' => '000000'])->json('data.signup_token');
    $student = $this->postJson('/api/v1/auth/signup/complete', ['signup_token' => $t, 'first_name' => 'A', 'last_name' => 'B',
        'country_iso2' => 'NP', 'accept_terms' => true, 'accept_ai_processing' => true])->json('data.tokens.access_token');
    app('auth')->forgetGuards();
    $this->withToken($student)->getJson('/api/v1/admin/me')->assertForbidden();
});

it('caps a staff session at 8 hours even when refreshed', function () {
    [, $t] = enrolledStaff();
    $next = $this->postJson('/api/v1/auth/refresh', ['refresh_token' => $t['refresh_token']])->assertOk()->json('data.tokens');
    expect($next['refresh_expires_at'])->toBe($t['refresh_expires_at'])
        ->and(now()->diffInMinutes($t['access_expires_at']))->toBeLessThanOrEqual(30);
    $this->travel(8 * 60 + 1)->minutes();
    $this->postJson('/api/v1/auth/refresh', ['refresh_token' => $next['refresh_token']])->assertStatus(401);
});

it('creates staff from the command line with a strong, non-breached password', function () {
    Http::fake(['api.pwnedpasswords.com/*' => Http::response('')]);
    $this->artisan('staff:create', ['email' => 'finance@example.test', '--first' => 'Hari', '--last' => 'KC', '--role' => ['finance_admin']])
        ->expectsQuestion('Password (at least 12 characters)', 'a long passphrase for finance')->assertSuccessful();
    $u = User::query()->where('email', 'finance@example.test')->first();
    expect($u->type)->toBe('staff')->and($u->getRoleNames()->all())->toBe(['finance_admin'])->and($u->mfa_enabled_at)->toBeNull();

    $this->artisan('staff:create', ['email' => 'weak@example.test', '--first' => 'W', '--last' => 'K'])
        ->expectsQuestion('Password (at least 12 characters)', 'short')->assertFailed();
});
