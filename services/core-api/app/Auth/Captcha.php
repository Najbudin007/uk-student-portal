<?php

namespace App\Auth;

use App\Exceptions\ApiException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Throwable;

/** CAPTCHA on code requests once an IP has asked for 3 codes in 10 minutes (docs/spec/04 §3.4, 01 §2.6). */
final class Captcha
{
    public static function check(?string $ip, ?string $token): void
    {
        if (config('otp.captcha.driver') === 'none' || ! $ip) {
            return;
        }
        $recent = DB::table('otp_challenges')->where('ip', $ip)->where('created_at', '>', now()->subMinutes(10))->count();
        if ($recent < config('otp.captcha.after_requests_per_ip')) {
            return;
        }
        if (! $token) {
            throw new ApiException(428, 'captcha_required', 'Please confirm you\'re not a robot.');
        }
        try {
            $ok = Http::asForm()->timeout(5)->post(config('otp.captcha.turnstile_verify_url'), [
                'secret' => config('otp.captcha.turnstile_secret'), 'response' => $token, 'remoteip' => $ip,
            ])->json('success') === true;
        } catch (Throwable) {
            $ok = false;
        }
        if (! $ok) {
            throw new ApiException(428, 'captcha_required', 'That check didn\'t work. Please try again.');
        }
    }
}
