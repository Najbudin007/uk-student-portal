<?php

namespace App\Providers;

use App\Auth\Otp\OtpSender;
use App\Auth\Otp\TestOtpSender;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use RuntimeException;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(OtpSender::class, function () {
            return match (config('otp.driver')) {
                'test' => new TestOtpSender,
                default => throw new RuntimeException('Unknown OTP_DRIVER "'.config('otp.driver').'". Configure an SMS provider.'),
            };
        });
    }

    public function boot(): void
    {
        // The test driver and test numbers must never reach production (docs/spec/04 §3.4).
        if ($this->app->isProduction() && (config('otp.driver') === 'test' || config('otp.test_numbers') !== [])) {
            throw new RuntimeException('OTP test driver/numbers are not allowed in production.');
        }
        if ($this->app->isProduction() && (config('otp.max_sends_per_phone_per_hour') > 5 || config('otp.max_wrong_per_phone_per_hour') > 10)) {
            throw new RuntimeException('OTP limits may not be loosened in production (docs/spec/04 §3.4).');
        }

        // docs/spec/01 §2.6
        RateLimiter::for('otp-ip', fn (Request $r) => Limit::perHour(config('otp.max_requests_per_ip_per_hour'))->by('otp:'.$r->ip()));
        RateLimiter::for('auth-ip', fn (Request $r) => Limit::perMinute(20)->by('auth:'.$r->ip()));
        RateLimiter::for('admin-user', fn (Request $r) => Limit::perMinute(120)->by('admin:'.($r->user()?->id ?? $r->ip())));
        RateLimiter::for('partner-user', fn (Request $r) => Limit::perMinute(120)->by('partner:'.($r->user()?->id ?? $r->ip())));
        RateLimiter::for('api-user', fn (Request $r) => Limit::perMinute(300)->by('user:'.($r->user()?->id ?? $r->ip())));
    }
}
