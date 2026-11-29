<?php

namespace App\Auth;

use RuntimeException;

/** Keyed hashing for OTP codes and phone numbers: codes and phones are never stored in plaintext form for matching. */
final class Pepper
{
    public static function hmac(string $value): string
    {
        $key = (string) config('otp.pepper');
        if (strlen($key) < 32) {
            throw new RuntimeException('OTP_PEPPER must be set (at least 32 characters). Generate one with: openssl rand -hex 32');
        }

        return hash_hmac('sha256', $value, $key);
    }

    public static function phoneHash(string $e164): string
    {
        return self::hmac('phone:'.$e164);
    }
}
