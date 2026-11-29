<?php

use App\Auth\Otp\OtpSender;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

const TEST_PHONE = '+9779800000001';

function requestCode(string $phone = '9800000001', string $iso = 'NP'): TestResponse
{
    return test()->postJson('/api/v1/auth/otp/request', ['phone' => $phone, 'country_iso2' => $iso]);
}

function verifyCode(string $challenge, string $code = '000000'): TestResponse
{
    return test()->postJson('/api/v1/auth/otp/verify', ['challenge_id' => $challenge, 'code' => $code]);
}

function signUp(array $overrides = []): TestResponse
{
    $challenge = requestCode()->json('data.challenge_id');
    $token = verifyCode($challenge)->json('data.signup_token');

    return test()->postJson('/api/v1/auth/signup/complete', $overrides + [
        'signup_token' => $token, 'first_name' => 'Asha', 'last_name' => 'Gurung', 'country_iso2' => 'NP',
        'accept_terms' => true, 'accept_ai_processing' => true,
    ]);
}

/** A sender that records codes, standing in for a real SMS provider. */
function fakeSms(): object
{
    $fake = new class implements OtpSender
    {
        public array $sent = [];

        public function canSendTo(string $e164): bool
        {
            return true;
        }

        public function send(string $e164, string $code, string $channel): ?string
        {
            $this->sent[] = compact('e164', 'code', 'channel');

            return 'fake-ref';
        }

        public function name(): string
        {
            return 'fake';
        }
    };
    app()->instance(OtpSender::class, $fake);

    return $fake;
}

it('sends a code and answers the same for new and existing numbers (no enumeration)', function () {
    $new = requestCode()->assertStatus(202)->json('data');
    signUp();
    $existing = requestCode()->assertStatus(202)->json('data');

    expect(array_keys($new))->toBe(['challenge_id', 'expires_in', 'resend_after', 'channel'])
        ->and(array_keys($existing))->toBe(array_keys($new))
        ->and($new['expires_in'])->toBe(300)->and($new['resend_after'])->toBe(30);
});

it('rejects invalid, landline and unsupported numbers with phone_invalid', function (string $phone, string $iso) {
    requestCode($phone, $iso)->assertStatus(422)->assertJsonPath('error.code', 'phone_invalid');
})->with([['123', 'NP'], ['014412345', 'NP'], ['+12025550123', 'US']]);

it('never stores the code in plain text', function () {
    $sms = fakeSms();
    requestCode('9841234567');
    $code = $sms->sent[0]['code'];
    $row = DB::table('otp_challenges')->first();
    expect($code)->toMatch('/^\d{6}$/')
        ->and($row->code_hmac)->not->toContain($code)->toHaveLength(64)
        ->and($sms->sent[0]['e164'])->toBe('+9779841234567');
});

it('signs up a new number: user, consents, student role and one free demo', function () {
    $res = signUp(['email' => 'asha@example.com'])->assertCreated();
    $user = DB::table('users')->where('phone_e164', TEST_PHONE)->first();

    expect($res->json('data.user.first_name'))->toBe('Asha')
        ->and($res->json('data.user.phone_masked'))->toBe('+977 98••••••01')
        ->and($res->json('data.user'))->not->toHaveKey('phone_e164')
        ->and($res->json('data.user.timezone'))->toBe('Asia/Kathmandu')
        ->and($res->json('data.tokens.token_type'))->toBe('Bearer')
        ->and($user->type)->toBe('student')->and($user->status)->toBe('active')->and($user->phone_verified_at)->not->toBeNull()
        ->and(DB::table('consents')->where('user_id', $user->id)->pluck('type')->sort()->values()->all())
        ->toBe(['ai_processing', 'marketing', 'privacy', 'terms'])
        ->and(DB::table('model_has_roles')->join('roles', 'roles.id', '=', 'role_id')->where('model_id', $user->id)->value('name'))->toBe('student');

    $this->withToken($res->json('data.tokens.access_token'))->getJson('/api/v1/me/credits')
        ->assertOk()->assertExactJson(['data' => ['demo' => 1, 'interview' => 0, 'free_demo_used' => false]]);
});

it('requires terms and AI-processing consent to sign up', function () {
    signUp(['accept_terms' => false, 'accept_ai_processing' => false])->assertStatus(422)
        ->assertJsonPath('error.code', 'validation_failed')
        ->assertJsonStructure(['error' => ['details' => ['accept_terms', 'accept_ai_processing']]]);
});

it('signs an existing user straight in', function () {
    signUp();
    $res = verifyCode(requestCode()->json('data.challenge_id'))->assertOk();
    expect($res->json('data.is_new_user'))->toBeFalse()->and($res->json('data.tokens.access_token'))->toBeString();
});

it('gives no second free demo to a re-created account with the same number', function () {
    $first = signUp()->json('data.tokens.access_token');
    DB::table('users')->where('phone_e164', TEST_PHONE)->update(['deleted_at' => now(), 'phone_e164' => null, 'email' => 'deleted@example.test']);
    $second = signUp()->assertCreated()->json('data.tokens.access_token');

    $this->withToken($second)->getJson('/api/v1/me/credits')->assertJsonPath('data.demo', 0);
});

it('counts down wrong codes and locks on the sixth attempt', function () {
    $c = requestCode()->json('data.challenge_id');
    foreach ([4, 3, 2, 1, 0] as $left) {
        verifyCode($c, '123456')->assertStatus(422)->assertJsonPath('error.code', 'otp_invalid')->assertJsonPath('error.details.attempts_remaining', $left);
    }
    verifyCode($c, '000000')->assertStatus(423)->assertJsonPath('error.code', 'otp_locked');
});

it('rejects expired and reused codes', function () {
    $c = requestCode()->json('data.challenge_id');
    DB::table('otp_challenges')->update(['expires_at' => now()->subSecond()]);
    verifyCode($c)->assertStatus(422)->assertJsonPath('error.code', 'otp_expired');

    $c2 = requestCode()->json('data.challenge_id');
    verifyCode($c2)->assertOk();
    verifyCode($c2)->assertStatus(422)->assertJsonPath('error.code', 'otp_invalid');
});

it('invalidates the previous code when a new one is requested', function () {
    $old = requestCode()->json('data.challenge_id');
    requestCode();
    verifyCode($old)->assertStatus(422)->assertJsonPath('error.code', 'otp_invalid');
});

it('limits sends to 5 per number per hour with Retry-After', function () {
    for ($i = 0; $i < 5; $i++) {
        requestCode()->assertStatus(202);
    }
    requestCode()->assertStatus(429)->assertHeader('Retry-After')->assertJsonPath('error.code', 'rate_limited');
});

it('enforces the resend wait (30 s, then 60 s)', function () {
    $c = requestCode()->json('data.challenge_id');
    $this->postJson('/api/v1/auth/otp/resend', ['challenge_id' => $c])->assertStatus(429)->assertHeader('Retry-After');
    DB::table('otp_challenges')->update(['updated_at' => now()->subSeconds(31)]);
    $this->postJson('/api/v1/auth/otp/resend', ['challenge_id' => $c])->assertStatus(202)->assertJsonPath('data.resend_after', 60);
});

it('expires the sign-up token after 10 minutes', function () {
    $token = verifyCode(requestCode()->json('data.challenge_id'))->json('data.signup_token');
    DB::table('signup_tokens')->update(['expires_at' => now()->subSecond()]);
    $this->postJson('/api/v1/auth/signup/complete', ['signup_token' => $token, 'first_name' => 'A', 'last_name' => 'B',
        'country_iso2' => 'NP', 'accept_terms' => true, 'accept_ai_processing' => true])
        ->assertStatus(401)->assertJsonPath('error.code', 'signup_expired');
});

it('only lets test numbers sign in with the test driver', function () {
    requestCode('9841234567')->assertStatus(503)->assertJsonPath('error.code', 'sms_unavailable');
});
