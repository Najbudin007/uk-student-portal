<?php

namespace App\Auth\Otp;

use App\Auth\Pepper;
use App\Exceptions\ApiException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Phone OTP challenges (docs/spec/04 §3.4). Limits are counted from otp_challenges, the audit trail, so they hold
 * across servers without Redis. Codes are stored only as HMACs and compared in constant time.
 */
final class OtpService
{
    public function __construct(private readonly OtpSender $sender) {}

    /** @return array{challenge_id: string, expires_in: int, resend_after: int, channel: string} */
    /** @param 'login'|'link_phone'|'change_phone'|'reauth' $purpose */
    public function request(string $phone, string $channel, ?string $ip, string $purpose = 'login', ?int $userId = null): array
    {
        $this->assertSendLimits($phone);
        if (! $this->sender->canSendTo($phone)) {
            throw new ApiException(503, 'sms_unavailable', 'We can\'t send a code to this number yet. Please try again later.');
        }

        return DB::transaction(function () use ($phone, $channel, $ip, $purpose, $userId) {
            // A new request invalidates earlier open challenges for this phone.
            DB::table('otp_challenges')->where('phone_e164', $phone)->whereNull('consumed_at')->update(['consumed_at' => now()]);
            $publicId = (string) Str::ulid();
            $code = $this->newCode($phone);
            DB::table('otp_challenges')->insert([
                'public_id' => $publicId, 'phone_e164' => $phone, 'purpose' => $purpose, 'user_id' => $userId, 'code_hmac' => $this->codeHmac($publicId, $code),
                'channel' => $channel, 'provider' => $this->sender->name(), 'ip' => $ip,
                'expires_at' => now()->addSeconds(config('otp.code_ttl_seconds')),
            ]);
            $ref = $this->sender->send($phone, $code, $channel);
            DB::table('otp_challenges')->where('public_id', $publicId)->update(['provider_ref' => $ref, 'delivery_status' => 'sent']);

            return $this->challengeResponse($publicId, 1, $channel);
        });
    }

    /** @return array{challenge_id: string, expires_in: int, resend_after: int, channel: string} */
    public function resend(string $challengeId, ?string $channel): array
    {
        $c = $this->openChallenge($challengeId);
        $wait = $this->resendAfter($c->send_count) - (int) Carbon::parse($c->updated_at)->diffInSeconds(now());
        if ($wait > 0) {
            throw ApiException::rateLimited($wait, 'Please wait before asking for another code.');
        }
        $this->assertSendLimits($c->phone_e164);
        $code = $this->newCode($c->phone_e164);
        $channel ??= $c->channel;
        DB::table('otp_challenges')->where('id', $c->id)->update([
            'code_hmac' => $this->codeHmac($c->public_id, $code), 'send_count' => $c->send_count + 1, 'attempts' => 0, 'channel' => $channel,
            'expires_at' => now()->addSeconds(config('otp.code_ttl_seconds')), 'updated_at' => now(),
        ]);
        $this->sender->send($c->phone_e164, $code, $channel);

        return $this->challengeResponse($c->public_id, $c->send_count + 1, $channel);
    }

    /**
     * Returns the verified phone (E.164). Consumes the challenge. A challenge only verifies for the purpose (and user)
     * it was issued for, so a re-auth or phone-link code can't sign anyone in, and vice versa.
     */
    public function verify(string $challengeId, string $code, string $purpose = 'login', ?int $userId = null): string
    {
        $c = DB::table('otp_challenges')->where('public_id', $challengeId)->first();
        if (! $c || $c->consumed_at !== null || $c->purpose !== $purpose || ($c->user_id !== null ? (int) $c->user_id : null) !== $userId) {
            throw new ApiException(422, 'otp_invalid', 'That code didn\'t match. Request a new one.', ['attempts_remaining' => 0]);
        }
        $max = config('otp.max_attempts_per_challenge');
        if ($c->locked_at !== null || $c->attempts >= $max || $this->phoneLocked($c->phone_e164)) {
            DB::table('otp_challenges')->where('id', $c->id)->whereNull('locked_at')->update(['locked_at' => now()]);
            throw new ApiException(423, 'otp_locked', 'Too many wrong codes. Please try again in an hour.');
        }
        if (Carbon::parse($c->expires_at)->isPast()) {
            throw new ApiException(422, 'otp_expired', 'This code has expired. Request a new one.');
        }
        if (! hash_equals($c->code_hmac, $this->codeHmac($c->public_id, $code))) {
            DB::table('otp_challenges')->where('id', $c->id)->increment('attempts');
            $this->recordAttempt($c->phone_e164, false);
            $remaining = max(0, $max - ($c->attempts + 1));

            throw new ApiException(422, 'otp_invalid', 'That code didn\'t match.', ['attempts_remaining' => $remaining]);
        }
        $consumed = DB::table('otp_challenges')->where('id', $c->id)->whereNull('consumed_at')->update(['consumed_at' => now()]);
        if ($consumed !== 1) {   // lost a race with another request using the same code
            throw new ApiException(422, 'otp_invalid', 'That code has already been used.', ['attempts_remaining' => 0]);
        }
        $this->recordAttempt($c->phone_e164, true);

        return $c->phone_e164;
    }

    private function assertSendLimits(string $phone): void
    {
        $hour = (int) DB::table('otp_challenges')->where('phone_e164', $phone)->where('updated_at', '>', now()->subHour())->sum('send_count');
        if ($hour >= config('otp.max_sends_per_phone_per_hour')) {
            throw ApiException::rateLimited(3600, 'Too many codes sent to this number. Please try again in an hour.');
        }
        $day = (int) DB::table('otp_challenges')->where('phone_e164', $phone)->where('updated_at', '>', now()->subDay())->sum('send_count');
        if ($day >= config('otp.max_sends_per_phone_per_day')) {
            throw ApiException::rateLimited(86400, 'Too many codes sent to this number today. Please try again tomorrow.');
        }
    }

    private function phoneLocked(string $phone): bool
    {
        return DB::table('login_attempts')->where('method', 'otp')->where('identifier_hash', Pepper::phoneHash($phone))
            ->where('succeeded', false)->where('created_at', '>', now()->subHour())->count() >= config('otp.max_wrong_per_phone_per_hour');
    }

    private function openChallenge(string $challengeId): object
    {
        $c = DB::table('otp_challenges')->where('public_id', $challengeId)->whereNull('consumed_at')->whereNull('locked_at')->first();
        if (! $c) {
            throw new ApiException(422, 'otp_invalid', 'This sign-in attempt has ended. Please start again.');
        }

        return $c;
    }

    private function recordAttempt(string $phone, bool $succeeded): void
    {
        DB::table('login_attempts')->insert(['method' => 'otp', 'identifier_hash' => Pepper::phoneHash($phone), 'ip' => request()?->ip(), 'succeeded' => $succeeded]);
    }

    private function newCode(string $phone): string
    {
        if ($this->sender instanceof TestOtpSender || (! app()->isProduction() && in_array($phone, config('otp.test_numbers'), true))) {
            return config('otp.test_code');
        }

        return str_pad((string) random_int(0, 999_999), 6, '0', STR_PAD_LEFT);
    }

    private function codeHmac(string $challengeId, string $code): string
    {
        return Pepper::hmac("otp:{$challengeId}:{$code}");
    }

    private function resendAfter(int $sendCount): int
    {
        $steps = config('otp.resend_after_seconds');

        return $steps[min($sendCount - 1, count($steps) - 1)];
    }

    /** @return array{challenge_id: string, expires_in: int, resend_after: int, channel: string} */
    private function challengeResponse(string $publicId, int $sendCount, string $channel): array
    {
        return ['challenge_id' => $publicId, 'expires_in' => config('otp.code_ttl_seconds'), 'resend_after' => $this->resendAfter($sendCount), 'channel' => $channel];
    }
}
