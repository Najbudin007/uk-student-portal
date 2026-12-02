<?php

namespace App\Auth\Staff;

use App\Auth\Pepper;
use App\Auth\TokenService;
use App\Exceptions\ApiException;
use App\Models\User;
use App\Partner\Memberships;
use App\Support\Audit;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use PragmaRX\Google2FA\Google2FA;

/**
 * Staff and consultancy (partner) sign-in (docs/spec/03 §5, 11 §2): email + password, then a mandatory authenticator
 * (TOTP) code. Anyone without MFA must enrol on first sign-in; there is no way to skip it. Staff get admin tokens;
 * partner users get partner tokens bound to one consultancy they are an active member of.
 */
final class StaffAuthService
{
    public const MAX_FAILURES = 5;            // per email per 15 minutes

    public const MFA_MAX_ATTEMPTS = 5;        // per challenge

    public function __construct(private readonly Google2FA $totp, private readonly TokenService $tokens, private readonly Memberships $memberships) {}

    /** @return array<string, mixed> step 2 instructions: enrol (with a new secret) or verify */
    public function password(string $email, string $password, string $type = 'staff'): array
    {
        $email = strtolower(trim($email));
        if ($this->recentFailures($email) >= self::MAX_FAILURES) {
            throw new ApiException(423, 'account_locked', 'Too many failed sign-ins. Try again in 15 minutes.');
        }
        $user = User::query()->where('email', $email)->where('type', $type)->whereNull('deleted_at')->first();
        // Always run a hash check, so a missing account takes as long as a wrong password (no enumeration by timing).
        $ok = Hash::check($password, $user?->password_hash ?? '$2y$12$'.str_repeat('a', 53));
        if (! $user || ! $ok || $user->status !== 'active') {
            $this->recordAttempt('password', $email, false);

            throw new ApiException(401, 'invalid_credentials', 'Email or password is incorrect.');
        }
        $this->recordAttempt('password', $email, true);
        if ($type === 'consultancy_user' && $this->memberships->of((int) $user->id)->isEmpty()) {
            throw new ApiException(403, 'consultancy_unavailable', 'Your consultancy is not active on InterviewReady, or you are no longer on its team.');
        }

        $token = Str::random(48);
        $enrol = $user->mfa_enabled_at === null;
        $secret = $enrol ? $this->totp->generateSecretKey(32) : null;
        DB::table('mfa_challenges')->insert([
            'token_hash' => hash('sha256', $token), 'user_id' => $user->id, 'purpose' => $enrol ? 'enrol' : 'verify',
            'secret_encrypted' => $secret ? Crypt::encryptString($secret) : null, 'expires_at' => now()->addMinutes(5),
        ]);

        return $enrol
            ? ['mfa' => 'enrol', 'mfa_token' => $token, 'secret' => $secret,
                'otpauth_url' => $this->totp->getQRCodeUrl(config('app.name').($type === 'staff' ? ' Admin' : ' Partner'), $user->email, $secret)]
            : ['mfa' => 'verify', 'mfa_token' => $token];
    }

    /**
     * @param  ?string  $consultancy  partner users in several consultancies pick one (public id); default: the first
     * @return array{user: User, tokens: array<string, mixed>, consultancy_id: ?int}
     */
    public function mfa(string $mfaToken, string $code, ?string $consultancy = null, string $type = 'staff'): array
    {
        $c = DB::table('mfa_challenges')->where('token_hash', hash('sha256', $mfaToken))->first();
        if (! $c || $c->consumed_at !== null || Carbon::parse($c->expires_at)->isPast()) {
            throw new ApiException(401, 'mfa_expired', 'Your sign-in expired. Please start again.');
        }
        if ($c->attempts >= self::MFA_MAX_ATTEMPTS) {
            throw new ApiException(423, 'mfa_locked', 'Too many wrong codes. Please start again.');
        }
        $user = User::query()->findOrFail($c->user_id);
        if ($user->type !== $type) {   // a partner challenge can't be finished on the staff endpoint, or the reverse
            throw new ApiException(401, 'mfa_expired', 'Your sign-in expired. Please start again.');
        }
        $partner = $user->type === 'consultancy_user';
        $cid = null;
        if ($partner) {
            $all = $this->memberships->of((int) $user->id);
            $m = $consultancy ? $all->firstWhere('consultancy_public_id', $consultancy) : $all->first();
            if (! $m) {
                throw new ApiException(403, 'consultancy_unavailable', 'Your consultancy is not active on InterviewReady, or you are no longer on its team.');
            }
            $cid = (int) $m->consultancy_id;
        }
        $secret = Crypt::decryptString($c->purpose === 'enrol' ? $c->secret_encrypted : $user->mfa_secret_encrypted);
        // verifyKeyNewer rejects the last accepted time step, so a code can't be replayed.
        $step = $this->totp->verifyKeyNewer($secret, $code, $user->mfa_last_timestep ?? 0, 1);
        if ($step === false) {
            DB::table('mfa_challenges')->where('token_hash', $c->token_hash)->increment('attempts');
            $this->recordAttempt('mfa', (string) $user->email, false);

            throw new ApiException(422, 'mfa_invalid', 'That code didn\'t match.', ['attempts_remaining' => self::MFA_MAX_ATTEMPTS - $c->attempts - 1]);
        }
        $result = DB::transaction(function () use ($c, $user, $step, $partner, $cid) {
            $consumed = DB::table('mfa_challenges')->where('token_hash', $c->token_hash)->whereNull('consumed_at')->update(['consumed_at' => now(), 'updated_at' => now()]);
            if ($consumed !== 1) {
                throw new ApiException(401, 'mfa_expired', 'Your sign-in expired. Please start again.');
            }
            $fill = ['mfa_last_timestep' => is_int($step) ? $step : null];
            if ($c->purpose === 'enrol') {
                $fill += ['mfa_secret_encrypted' => $c->secret_encrypted, 'mfa_enabled_at' => now()];
            }
            $user->forceFill($fill)->save();

            return ['user' => $user->refresh(), 'consultancy_id' => $cid,
                'tokens' => $partner ? $this->tokens->issue($user, 'partner', null, 'partner', null, $cid) : $this->tokens->issue($user, 'admin', null, 'admin')];
        });
        $this->recordAttempt('mfa', (string) $user->email, true);
        $who = $partner ? 'partner' : 'staff';
        Audit::log($c->purpose === 'enrol' ? "{$who}.mfa_enrolled" : "{$who}.signed_in", $user->id, $who, 'user', $user->id, null, null, $cid ? ['consultancy_id' => $cid] : null);

        return $result;
    }

    private function recentFailures(string $email): int
    {
        return DB::table('login_attempts')->whereIn('method', ['password', 'mfa'])->where('identifier_hash', Pepper::hmac('email:'.$email))
            ->where('succeeded', false)->where('created_at', '>', now()->subMinutes(15))->count();
    }

    private function recordAttempt(string $method, string $email, bool $ok): void
    {
        DB::table('login_attempts')->insert(['method' => $method, 'identifier_hash' => Pepper::hmac('email:'.strtolower($email)), 'ip' => request()?->ip(), 'succeeded' => $ok]);
    }
}
