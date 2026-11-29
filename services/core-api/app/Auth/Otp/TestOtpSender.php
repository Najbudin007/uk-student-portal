<?php

namespace App\Auth\Otp;

/**
 * No SMS is sent. Only numbers in OTP_TEST_NUMBERS can sign in, with the fixed code 000000.
 * AppServiceProvider refuses to boot with this driver in production.
 */
final class TestOtpSender implements OtpSender
{
    public function canSendTo(string $e164): bool
    {
        return in_array($e164, config('otp.test_numbers'), true);
    }

    public function send(string $e164, string $code, string $channel): ?string
    {
        return null;
    }

    public function name(): string
    {
        return 'test';
    }
}
