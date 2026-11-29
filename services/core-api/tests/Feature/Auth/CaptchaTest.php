<?php

use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;

beforeEach(fn () => config(['otp.captcha.driver' => 'turnstile', 'otp.captcha.turnstile_secret' => '1x0000000000000000000000000000000AA']));

function codeRequest(?string $captcha = null): TestResponse
{
    return test()->postJson('/api/v1/auth/otp/request', array_filter(['phone' => '+9779800000001', 'captcha_token' => $captcha]));
}

it('asks for a CAPTCHA after 3 code requests from one IP in 10 minutes', function () {
    Http::fake(['challenges.cloudflare.com/*' => Http::response(['success' => true])]);
    for ($i = 0; $i < 3; $i++) {
        codeRequest()->assertStatus(202);
    }
    codeRequest()->assertStatus(428)->assertJsonPath('error.code', 'captcha_required');
    codeRequest('XXXX.DUMMY.TOKEN.XXXX')->assertStatus(202);
    Http::assertSent(fn ($r) => $r['secret'] === '1x0000000000000000000000000000000AA' && $r['response'] === 'XXXX.DUMMY.TOKEN.XXXX');
});

it('rejects a CAPTCHA token Cloudflare does not accept', function () {
    Http::fake(['challenges.cloudflare.com/*' => Http::response(['success' => false, 'error-codes' => ['invalid-input-response']])]);
    for ($i = 0; $i < 3; $i++) {
        codeRequest();
    }
    codeRequest('bad-token')->assertStatus(428);
});

it('is off when no CAPTCHA provider is configured', function () {
    config(['otp.captcha.driver' => 'none']);
    for ($i = 0; $i < 4; $i++) {
        codeRequest()->assertStatus(202);
    }
});
