<?php

use Firebase\JWT\JWT;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;

const GOOGLE_CLIENT = '829603976329-test.apps.googleusercontent.com';
const NONCE = 'nonce-0123456789abcdef';

beforeEach(function () {
    config(['services.google.client_id' => GOOGLE_CLIENT]);
    // A local RSA key stands in for Google's signing key; its public half is served as the JWKS.
    $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
    openssl_pkey_export($key, $pem);
    $d = openssl_pkey_get_details($key)['rsa'];
    $b64 = fn (string $v) => rtrim(strtr(base64_encode($v), '+/', '-_'), '=');
    test()->googlePem = $pem;
    Http::fake(['www.googleapis.com/*' => Http::response(['keys' => [['kty' => 'RSA', 'alg' => 'RS256', 'use' => 'sig', 'kid' => 'k1', 'n' => $b64($d['n']), 'e' => $b64($d['e'])]]])]);
});

function idToken(array $overrides = []): string
{
    return JWT::encode($overrides + [
        'iss' => 'https://accounts.google.com', 'aud' => GOOGLE_CLIENT, 'sub' => '1234567890', 'email' => 'Asha.Gurung@gmail.com',
        'email_verified' => true, 'given_name' => 'Asha', 'family_name' => 'Gurung', 'nonce' => NONCE,
        'iat' => time(), 'exp' => time() + 3600,
    ], test()->googlePem, 'RS256', 'k1');
}

function google(array $claims = [], string $nonce = NONCE): TestResponse
{
    return test()->postJson('/api/v1/auth/oauth/google/token', ['id_token' => idToken($claims), 'nonce' => $nonce]);
}

function completeGoogleSignup(string $token): TestResponse
{
    return test()->postJson('/api/v1/auth/signup/complete', ['signup_token' => $token, 'first_name' => 'Asha', 'last_name' => 'Gurung',
        'country_iso2' => 'NP', 'email' => 'attacker@example.com', 'accept_terms' => true, 'accept_ai_processing' => true]);
}

it('starts sign-up for a new Google account with name and email from Google', function () {
    $r = google()->assertOk()->json('data');
    expect($r['is_new_user'])->toBeTrue()->and($r['prefill'])->toBe(['first_name' => 'Asha', 'last_name' => 'Gurung', 'email' => 'asha.gurung@gmail.com']);

    $u = completeGoogleSignup($r['signup_token'])->assertCreated()->json('data.user');
    $row = DB::table('users')->where('public_id', $u['id'])->first();
    expect($u['email'])->toBe('asha.gurung@gmail.com')   // from Google, not from the request body
        ->and($u['sign_in_methods'])->toBe(['google'])
        ->and($row->email_verified_at)->not->toBeNull()->and($row->phone_e164)->toBeNull()
        ->and(DB::table('credit_balances')->where(['user_id' => $row->id, 'credit_type' => 'demo'])->value('balance'))->toBe(1);
});

it('signs a returning Google user straight in', function () {
    completeGoogleSignup(google()->json('data.signup_token'));
    $r = google()->assertOk()->json('data');
    expect($r['is_new_user'])->toBeFalse()->and($r['tokens']['access_token'])->toBeString();
});

it('links Google to an existing account with the same verified email', function () {
    $id = DB::table('users')->insertGetId(['public_id' => str_repeat('U', 26), 'type' => 'student', 'phone_e164' => '+9779800000001',
        'email' => 'asha.gurung@gmail.com', 'email_verified_at' => now(), 'first_name' => 'Asha', 'last_name' => 'G', 'status' => 'active',
        'terms_accepted_at' => now(), 'privacy_version' => '1']);
    expect(google()->json('data.is_new_user'))->toBeFalse()
        ->and(DB::table('social_accounts')->where('user_id', $id)->value('provider_user_id'))->toBe('1234567890');
});

it('never links to an account whose email is not verified', function () {
    DB::table('users')->insert(['public_id' => str_repeat('V', 26), 'type' => 'student', 'phone_e164' => '+9779800000001',
        'email' => 'asha.gurung@gmail.com', 'first_name' => 'A', 'last_name' => 'G', 'status' => 'active', 'terms_accepted_at' => now(), 'privacy_version' => '1']);
    $r = google()->json('data');
    expect($r['is_new_user'])->toBeTrue();
    completeGoogleSignup($r['signup_token'])->assertStatus(409)->assertJsonPath('error.code', 'email_in_use');
});

it('rejects tokens for another app, from another issuer, expired, badly signed or replayed', function (array $claims, string $nonce, int $status, string $code) {
    google($claims, $nonce)->assertStatus($status)->assertJsonPath('error.code', $code);
})->with([
    'wrong audience' => [['aud' => 'someone-else.apps.googleusercontent.com'], NONCE, 401, 'google_token_invalid'],
    'wrong issuer' => [['iss' => 'https://evil.example.com'], NONCE, 401, 'google_token_invalid'],
    'expired' => [['exp' => time() - 3600, 'iat' => time() - 7200], NONCE, 401, 'google_token_invalid'],
    'wrong nonce (replay)' => [[], 'another-nonce-0123456789', 400, 'google_nonce_mismatch'],
    'email not verified' => [['email_verified' => false], NONCE, 422, 'google_email_unverified'],
]);

it('rejects a token signed with a different key', function () {
    $other = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
    openssl_pkey_export($other, $pem);
    $forged = JWT::encode(['iss' => 'https://accounts.google.com', 'aud' => GOOGLE_CLIENT, 'sub' => '1', 'email' => 'x@gmail.com',
        'email_verified' => true, 'nonce' => NONCE, 'exp' => time() + 600], $pem, 'RS256', 'k1');
    $this->postJson('/api/v1/auth/oauth/google/token', ['id_token' => $forged, 'nonce' => NONCE])->assertStatus(401);
});

it('gives no second free demo to a re-created account with the same Google account', function () {
    $u = completeGoogleSignup(google()->json('data.signup_token'))->json('data.user');
    $id = DB::table('users')->where('public_id', $u['id'])->value('id');
    DB::table('social_accounts')->where('user_id', $id)->delete();
    DB::table('users')->where('id', $id)->update(['deleted_at' => now(), 'email' => null, 'phone_e164' => '+9779800000003']);
    $again = completeGoogleSignup(google()->json('data.signup_token'))->assertCreated()->json('data.user.id');
    expect(DB::table('credit_balances')->where('user_id', DB::table('users')->where('public_id', $again)->value('id'))->value('balance') ?? 0)->toBe(0);
});

it('says so when Google sign-in is not configured', function () {
    config(['services.google.client_id' => null]);
    google()->assertStatus(503)->assertJsonPath('error.code', 'google_unavailable');
});
