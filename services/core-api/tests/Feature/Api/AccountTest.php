<?php

use Illuminate\Support\Facades\DB;

/** Fresh re-auth by SMS code for the signed-in student. */
function reauth(string $access): string
{
    $c = test()->withToken($access)->postJson('/api/v1/me/reauth/otp/request')->assertStatus(202)->json('data.challenge_id');

    return test()->withToken($access)->postJson('/api/v1/me/reauth/otp/verify', ['challenge_id' => $c, 'code' => '000000'])->assertOk()->json('data.reauth_token');
}

function fresh(): void
{
    app('auth')->forgetGuards();
}

it('lists this device and others, and signs another device out', function () {
    $a = phoneStudent();
    fresh();
    $b = phoneStudent();   // same student, second device
    fresh();
    $list = $this->withToken($a['access_token'])->getJson('/api/v1/me/sessions')->assertOk()->json('data');
    expect($list)->toHaveCount(2)->and(collect($list)->where('current', true))->toHaveCount(1);

    $other = collect($list)->firstWhere('current', false)['id'];
    $this->withToken($a['access_token'])->deleteJson("/api/v1/me/sessions/{$other}")->assertNoContent();
    fresh();
    $this->withToken($b['access_token'])->getJson('/api/v1/me')->assertStatus(401);
    $this->withToken($a['access_token'])->deleteJson('/api/v1/me/sessions/'.str_repeat('Z', 26))->assertNotFound();
});

it('requires a fresh re-auth for export, deletion and Google unlink, and each grant works once', function () {
    $t = phoneStudent()['access_token'];
    $this->withToken($t)->getJson('/api/v1/me/export')->assertStatus(403)->assertJsonPath('error.code', 'reauth_required');
    $this->withToken($t)->deleteJson('/api/v1/me')->assertStatus(403);
    $this->withToken($t)->deleteJson('/api/v1/me/google')->assertStatus(404)->assertJsonPath('error.code', 'google_not_linked');

    $grant = reauth($t);
    $export = $this->withToken($t)->withHeader('X-Reauth-Token', $grant)->getJson('/api/v1/me/export')->assertOk();
    expect($export->headers->get('Content-Disposition'))->toContain('attachment')
        ->and($export->json('account.first_name'))->toBe('Asha')
        ->and($export->json('consents'))->toHaveCount(4)
        ->and($export->json('credits.0.reason'))->toBe('free_demo');
    $this->withToken($t)->withHeader('X-Reauth-Token', $grant)->getJson('/api/v1/me/export')->assertStatus(403);   // used
});

it('expires re-auth grants after 5 minutes', function () {
    $t = phoneStudent()['access_token'];
    $grant = reauth($t);
    $this->travel(6)->minutes();
    fresh();
    $t2 = phoneStudent()['access_token'];   // the access token above also expired; sign in again
    $this->withToken($t2)->withHeader('X-Reauth-Token', $grant)->getJson('/api/v1/me/export')->assertStatus(403);
});

it('never lets a re-auth code sign anyone in, or a sign-in code re-authenticate', function () {
    $t = phoneStudent()['access_token'];
    $re = $this->withToken($t)->postJson('/api/v1/me/reauth/otp/request')->json('data.challenge_id');
    fresh();
    $this->postJson('/api/v1/auth/otp/verify', ['challenge_id' => $re, 'code' => '000000'])->assertStatus(422)->assertJsonPath('error.code', 'otp_invalid');

    $login = $this->postJson('/api/v1/auth/otp/request', ['phone' => '+9779800000001'])->json('data.challenge_id');
    $this->withToken($t)->postJson('/api/v1/me/reauth/otp/verify', ['challenge_id' => $login, 'code' => '000000'])->assertStatus(422);
});

it('changes the phone number after re-auth, ends other sessions and frees the old number', function () {
    $a = phoneStudent('+9779800000001');
    fresh();
    $b = phoneStudent('+9779800000001');
    fresh();
    $grant = reauth($a['access_token']);
    $c = $this->withToken($a['access_token'])->postJson('/api/v1/me/phone/otp/request', ['phone' => '9800000002', 'country_iso2' => 'NP'])
        ->assertStatus(202)->json('data.challenge_id');
    $this->withToken($a['access_token'])->postJson('/api/v1/me/phone/verify', ['challenge_id' => $c, 'code' => '000000'])
        ->assertStatus(403)->assertJsonPath('error.code', 'reauth_required');   // a change needs the old number confirmed first
    $c = $this->withToken($a['access_token'])->postJson('/api/v1/me/phone/otp/request', ['phone' => '9800000002', 'country_iso2' => 'NP'])->json('data.challenge_id');
    $this->withToken($a['access_token'])->postJson('/api/v1/me/phone/verify', ['challenge_id' => $c, 'code' => '000000', 'reauth_token' => $grant])
        ->assertOk()->assertJsonPath('data.phone_masked', '+977 98••••••02');

    fresh();
    $this->withToken($b['access_token'])->getJson('/api/v1/me')->assertStatus(401);   // other device signed out
    $this->withToken($a['access_token'])->getJson('/api/v1/me')->assertOk();
    expect(DB::table('audit_logs')->where('action', 'account.phone_changed')->count())->toBe(1);
});

it('refuses a number already used by another account', function () {
    phoneStudent('+9779800000002');
    fresh();
    $t = phoneStudent('+9779800000001')['access_token'];
    $this->withToken($t)->postJson('/api/v1/me/phone/otp/request', ['phone' => '+9779800000002'])->assertStatus(409)->assertJsonPath('error.code', 'phone_in_use');
});

it('deletes the account after re-auth: signed out, profiles removed, number reusable without a second demo', function () {
    $t = phoneStudent()['access_token'];
    $this->withToken($t)->postJson('/api/v1/me/application-profiles', [])->assertStatus(422);
    $grant = reauth($t);
    $this->withToken($t)->withHeader('X-Reauth-Token', $grant)->deleteJson('/api/v1/me')->assertNoContent();
    fresh();
    $this->withToken($t)->getJson('/api/v1/me')->assertStatus(401);
    expect(DB::table('users')->whereNotNull('deleted_at')->value('status'))->toBe('deleted');

    $again = phoneStudent()['access_token'];   // a brand-new account on the same number
    $this->withToken($again)->getJson('/api/v1/me/credits')->assertJsonPath('data.demo', 0);
});

it('erases personal data 30 days after deletion', function () {
    $t = phoneStudent()['access_token'];
    $this->withToken($t)->withHeader('X-Reauth-Token', reauth($t))->deleteJson('/api/v1/me')->assertNoContent();
    $this->artisan('users:erase-deleted')->expectsOutput('Erased 0 account(s).');
    $this->travel(31)->days();
    $this->artisan('users:erase-deleted')->expectsOutput('Erased 1 account(s).');
    $u = DB::table('users')->first();
    expect($u->phone_e164)->toBeNull()->and($u->first_name)->toBe('Deleted')->and($u->email)->toEndWith('@invalid.invalid')
        ->and(DB::table('credit_ledger')->where('user_id', $u->id)->count())->toBe(1);   // financial record kept, anonymised owner
});

it('links Google, re-authenticates with it, and unlinks it only when a phone remains', function () {
    $pem = fakeGoogleKeys();
    $t = phoneStudent()['access_token'];
    $this->withToken($t)->postJson('/api/v1/me/google/link', ['id_token' => signedGoogleToken($pem), 'nonce' => 'nonce-0123456789abcdef'])
        ->assertOk()->assertJsonPath('data.sign_in_methods', ['phone', 'google'])->assertJsonPath('data.email', 'asha@gmail.com');

    // Re-auth with a different Google account is refused; with the linked one it works.
    $this->withToken($t)->postJson('/api/v1/me/reauth/google', ['id_token' => signedGoogleToken($pem, ['sub' => 'someone-else']), 'nonce' => 'nonce-0123456789abcdef'])
        ->assertStatus(403)->assertJsonPath('error.code', 'google_mismatch');
    $grant = $this->withToken($t)->postJson('/api/v1/me/reauth/google', ['id_token' => signedGoogleToken($pem), 'nonce' => 'nonce-0123456789abcdef'])
        ->assertOk()->json('data.reauth_token');

    $this->withToken($t)->withHeader('X-Reauth-Token', $grant)->deleteJson('/api/v1/me/google')->assertOk()->assertJsonPath('data.sign_in_methods', ['phone']);
});

it('lets a Google-only student add a phone, and blocks unlinking their only sign-in method', function () {
    $pem = fakeGoogleKeys();
    $v = $this->postJson('/api/v1/auth/oauth/google/token', ['id_token' => signedGoogleToken($pem), 'nonce' => 'nonce-0123456789abcdef'])->json('data');
    $t = $this->postJson('/api/v1/auth/signup/complete', ['signup_token' => $v['signup_token'], 'first_name' => 'Asha', 'last_name' => 'G',
        'country_iso2' => 'NP', 'accept_terms' => true, 'accept_ai_processing' => true])->json('data.tokens.access_token');
    $this->withToken($t)->deleteJson('/api/v1/me/google')->assertStatus(422)->assertJsonPath('error.code', 'last_sign_in_method');

    $c = $this->withToken($t)->postJson('/api/v1/me/phone/otp/request', ['phone' => '+9779800000003'])->assertStatus(202)->json('data.challenge_id');
    $this->withToken($t)->postJson('/api/v1/me/phone/verify', ['challenge_id' => $c, 'code' => '000000'])   // adding needs no re-auth
        ->assertOk()->assertJsonPath('data.sign_in_methods', ['phone', 'google']);
});
