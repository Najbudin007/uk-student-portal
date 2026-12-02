<?php

namespace App\Auth;

use App\Exceptions\ApiException;
use App\Models\User;
use App\Partner\Memberships;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Access token: Sanctum, 15 minutes. Refresh token: opaque, 30 days, single use, rotated on every refresh.
 * Tokens of one sign-in share a family; presenting a used refresh token revokes the whole family (docs/spec/03 §5).
 */
final class TokenService
{
    /**
     * @param  'student'|'admin'|'partner'  $audience  the token's ability; student, staff and partner routes each require theirs.
     *                                                 Partner tokens also carry "cid:{id}", the consultancy they act for.
     * @return array<string, mixed>
     */
    public function issue(User $user, ?string $deviceName = null, ?string $familyId = null, string $audience = 'student', ?Carbon $refreshExpires = null, ?int $consultancyId = null): array
    {
        $familyId ??= (string) Str::ulid();
        if (($audience === 'partner') !== ($consultancyId !== null)) {
            throw new \InvalidArgumentException('Partner tokens, and only they, are bound to a consultancy.');
        }
        $admin = in_array($audience, ['admin', 'partner'], true);   // staff-style sessions: short access, fixed 8-hour end
        $accessExpires = now()->addMinutes(config($admin ? 'tokens.admin_access_ttl_minutes' : 'tokens.access_ttl_minutes'));
        $refreshExpires ??= $admin ? now()->addHours(config('tokens.admin_session_hours')) : now()->addDays(config('tokens.refresh_ttl_days'));
        if ($accessExpires->greaterThan($refreshExpires)) {
            $accessExpires = $refreshExpires->copy();
        }
        $access = $user->createToken("family:{$familyId}", $consultancyId ? [$audience, "cid:{$consultancyId}"] : [$audience], $accessExpires);
        $refresh = Str::random(64);
        DB::table('refresh_tokens')->insert([
            'user_id' => $user->id, 'family_id' => $familyId, 'token_hash' => hash('sha256', $refresh), 'audience' => $audience, 'consultancy_id' => $consultancyId,
            'device_name' => $deviceName ? Str::limit($deviceName, 100, '') : null, 'ip' => request()?->ip(),
            'user_agent' => Str::limit((string) request()?->userAgent(), 500, ''), 'expires_at' => $refreshExpires,
        ]);
        $user->forceFill(['last_login_at' => now()])->save();

        return [
            'token_type' => 'Bearer',
            'access_token' => $access->plainTextToken,
            'access_expires_at' => $accessExpires->toIso8601ZuluString(),
            'refresh_token' => $refresh,
            'refresh_expires_at' => $refreshExpires->toIso8601ZuluString(),
        ];
    }

    /** @return array{user: User, tokens: array<string, mixed>} */
    public function refresh(string $refreshToken): array
    {
        // Revocations must commit even though we then reject the request, so they run outside the rotation
        // transaction (an exception inside it would roll them back).
        $failure = null;
        $result = DB::transaction(function () use ($refreshToken, &$failure) {
            $row = DB::table('refresh_tokens')->where('token_hash', hash('sha256', $refreshToken))->lockForUpdate()->first();
            if (! $row) {
                $failure = ['refresh_invalid', null];

                return null;
            }
            if ($row->revoked_at !== null) {
                $failure = ['refresh_reused', $row->family_id];   // reuse: someone else may hold this token

                return null;
            }
            if (Carbon::parse($row->expires_at)->isPast()) {
                $failure = ['refresh_expired', null];

                return null;
            }
            $user = User::query()->find($row->user_id);
            $partnerGone = $row->audience === 'partner'
                && ($user?->type !== 'consultancy_user' || app(Memberships::class)->of((int) $user->id)->doesntContain('consultancy_id', (int) $row->consultancy_id));
            if (! $user || $user->status !== 'active' || ($row->audience === 'admin' && $user->type !== 'staff') || $partnerGone) {
                $failure = ['unauthenticated', $row->family_id];

                return null;
            }
            DB::table('refresh_tokens')->where('id', $row->id)->update(['revoked_at' => now(), 'updated_at' => now()]);

            // Staff and partner sessions keep their original 8-hour end; student refresh tokens slide for 30 days.
            $cap = $row->audience !== 'student' ? Carbon::parse($row->expires_at) : null;

            return ['user' => $user, 'tokens' => $this->issue($user, $row->device_name, $row->family_id, $row->audience, $cap, $row->consultancy_id ? (int) $row->consultancy_id : null)];
        });
        if ($result === null) {
            [$code, $familyToRevoke] = $failure;
            if ($familyToRevoke) {
                $this->revokeFamily($familyToRevoke);
            }

            throw new ApiException(401, $code, 'Please sign in again.');
        }

        return $result;
    }

    public function revokeCurrent(User $user): void
    {
        $token = $user->currentAccessToken();
        if ($token instanceof PersonalAccessToken && str_starts_with($token->name, 'family:')) {
            $this->revokeFamily(substr($token->name, 7));
        }
    }

    public function revokeAll(User $user): void
    {
        DB::table('refresh_tokens')->where('user_id', $user->id)->whereNull('revoked_at')->update(['revoked_at' => now(), 'updated_at' => now()]);
        $user->tokens()->delete();
    }

    public function revokeFamily(string $familyId): void
    {
        DB::table('refresh_tokens')->where('family_id', $familyId)->whereNull('revoked_at')->update(['revoked_at' => now(), 'updated_at' => now()]);
        PersonalAccessToken::query()->where('name', "family:{$familyId}")->delete();
    }
}
