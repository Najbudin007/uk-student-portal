<?php

use Illuminate\Support\Facades\DB;

function tokens(): array
{
    $c = test()->postJson('/api/v1/auth/otp/request', ['phone' => '+9779800000002'])->json('data.challenge_id');
    $t = test()->postJson('/api/v1/auth/otp/verify', ['challenge_id' => $c, 'code' => '000000'])->json('data.signup_token');

    return test()->postJson('/api/v1/auth/signup/complete', ['signup_token' => $t, 'first_name' => 'Bikash', 'last_name' => 'Thapa',
        'country_iso2' => 'NP', 'accept_terms' => true, 'accept_ai_processing' => true])->json('data.tokens');
}

it('gives a 15-minute access token and a 30-day refresh token', function () {
    $t = tokens();
    expect(now()->diffInMinutes($t['access_expires_at']))->toBeGreaterThan(14)->toBeLessThanOrEqual(15)
        ->and((int) round(now()->diffInDays($t['refresh_expires_at'])))->toBe(30);
});

it('rejects expired access tokens', function () {
    $t = tokens();
    $this->travel(16)->minutes();
    $this->withToken($t['access_token'])->getJson('/api/v1/me')->assertStatus(401)->assertJsonPath('error.code', 'unauthenticated');
});

it('rotates refresh tokens, and reuse revokes the whole family', function () {
    $t = tokens();
    $next = $this->postJson('/api/v1/auth/refresh', ['refresh_token' => $t['refresh_token']])->assertOk()->json('data.tokens');
    expect($next['refresh_token'])->not->toBe($t['refresh_token']);
    $this->withToken($next['access_token'])->getJson('/api/v1/me')->assertOk();

    // The old refresh token is presented again: someone may have stolen it.
    $this->postJson('/api/v1/auth/refresh', ['refresh_token' => $t['refresh_token']])->assertStatus(401)->assertJsonPath('error.code', 'refresh_reused');
    $this->postJson('/api/v1/auth/refresh', ['refresh_token' => $next['refresh_token']])->assertStatus(401);
    app('auth')->forgetGuards();
    $this->withToken($next['access_token'])->getJson('/api/v1/me')->assertStatus(401);
});

it('logs out this device, or all devices', function () {
    $a = tokens();
    $c = $this->postJson('/api/v1/auth/otp/request', ['phone' => '+9779800000002'])->json('data.challenge_id');
    $b = $this->postJson('/api/v1/auth/otp/verify', ['challenge_id' => $c, 'code' => '000000'])->json('data.tokens');

    $this->withToken($a['access_token'])->postJson('/api/v1/auth/logout')->assertNoContent();
    app('auth')->forgetGuards();
    $this->withToken($a['access_token'])->getJson('/api/v1/me')->assertStatus(401);
    $this->postJson('/api/v1/auth/refresh', ['refresh_token' => $a['refresh_token']])->assertStatus(401);
    app('auth')->forgetGuards();
    $this->withToken($b['access_token'])->getJson('/api/v1/me')->assertOk();

    $this->withToken($b['access_token'])->postJson('/api/v1/auth/logout', ['all_devices' => true])->assertNoContent();
    expect(DB::table('refresh_tokens')->whereNull('revoked_at')->count())->toBe(0);
});

it('returns the error envelope with a trace id', function () {
    $res = $this->getJson('/api/v1/me')->assertStatus(401);
    expect($res->json('error'))->toHaveKeys(['code', 'message', 'details', 'trace_id'])
        ->and($res->json('error.trace_id'))->toBe($res->headers->get('X-Request-Id'));
});
