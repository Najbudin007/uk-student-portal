<?php

/*
| Phone OTP sign-in (docs/spec/04 §3.4, 01 §2.6). Limits are counted in the database (otp_challenges), so they hold
| across processes even without Redis.
*/
return [
    // HMAC key for OTP codes and phone hashes. Required; generate with `openssl rand -hex 32`.
    'pepper' => env('OTP_PEPPER'),

    // 'test': no SMS is sent; only OTP_TEST_NUMBERS can sign in, with code 000000. Forbidden in production.
    // Real providers (Sparrow SMS for Nepal, Twilio Verify, …) plug in behind App\Auth\Otp\OtpSender.
    'driver' => env('OTP_DRIVER', 'test'),

    'test_numbers' => array_values(array_filter(array_map('trim', explode(',', (string) env('OTP_TEST_NUMBERS', ''))))),
    'test_code' => '000000',

    'code_ttl_seconds' => 300,
    // Spec values (04 §3.4). The env overrides exist only so automated browser tests can sign in many times;
    // AppServiceProvider refuses looser limits in production.
    'max_attempts_per_challenge' => 5,
    'max_wrong_per_phone_per_hour' => (int) env('OTP_MAX_WRONG_PER_PHONE_PER_HOUR', 10),
    'resend_after_seconds' => [30, 60, 120],
    'max_sends_per_phone_per_hour' => (int) env('OTP_MAX_SENDS_PER_PHONE_PER_HOUR', 5),
    'max_sends_per_phone_per_day' => (int) env('OTP_MAX_SENDS_PER_PHONE_PER_DAY', 10),
    'max_requests_per_ip_per_hour' => (int) env('OTP_MAX_REQUESTS_PER_IP_PER_HOUR', 10),
    'signup_token_ttl_seconds' => 600,
    // Bot protection (docs/spec/04 §3.4): CAPTCHA after this many code requests from one IP in 10 minutes.
    // 'none' until Cloudflare Turnstile keys exist; 'turnstile' verifies the token with Cloudflare.
    'captcha' => [
        'driver' => env('CAPTCHA_DRIVER', 'none'),
        'after_requests_per_ip' => 3,
        'turnstile_secret' => env('TURNSTILE_SECRET_KEY'),
        'turnstile_verify_url' => 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    ],

    // Countries students may sign in from (rule 8: is_source countries), checked against the parsed number.
    'allowed_regions' => ['NP', 'IN', 'BD', 'PK', 'LK', 'NG', 'GH', 'GB'],
];
