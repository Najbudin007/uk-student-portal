<?php

namespace App\Auth;

use App\Exceptions\ApiException;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Sensitive actions (phone change, Google unlink, data export, account deletion) need a fresh OTP or Google
 * re-auth from the last 5 minutes (docs/spec/03 §5). A grant is single use.
 */
final class ReauthService
{
    public const TTL_SECONDS = 300;

    /** @return array{reauth_token: string, expires_in: int} */
    public function grant(User $user, string $method): array
    {
        $token = Str::random(48);
        DB::table('reauth_grants')->insert(['token_hash' => hash('sha256', $token), 'user_id' => $user->id, 'method' => $method,
            'expires_at' => now()->addSeconds(self::TTL_SECONDS)]);

        return ['reauth_token' => $token, 'expires_in' => self::TTL_SECONDS];
    }

    /** Consumes a valid grant, or throws 403 reauth_required. */
    public function consume(User $user, ?string $token): void
    {
        $used = $token ? DB::table('reauth_grants')->where('token_hash', hash('sha256', $token))->where('user_id', $user->id)
            ->whereNull('consumed_at')->where('expires_at', '>', now())->update(['consumed_at' => now(), 'updated_at' => now()]) : 0;
        if ($used !== 1) {
            throw new ApiException(403, 'reauth_required', 'For your security, confirm it\'s you first.');
        }
    }
}
