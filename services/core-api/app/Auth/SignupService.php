<?php

namespace App\Auth;

use App\Exceptions\ApiException;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** New-student sign-up after a verified phone (docs/spec/04 §3.2; 12 §5.1, §10.1). */
final class SignupService
{
    /** Default timezone by country of residence; the student can change it in account settings. */
    private const TIMEZONES = [
        'NP' => 'Asia/Kathmandu', 'IN' => 'Asia/Kolkata', 'BD' => 'Asia/Dhaka', 'PK' => 'Asia/Karachi', 'LK' => 'Asia/Colombo',
        'NG' => 'Africa/Lagos', 'GH' => 'Africa/Accra', 'GB' => 'Europe/London',
    ];

    public function createToken(string $phone): string
    {
        $token = Str::random(48);
        DB::table('signup_tokens')->insert([
            'token_hash' => hash('sha256', $token), 'phone_e164' => $phone,
            'expires_at' => now()->addSeconds(config('otp.signup_token_ttl_seconds')),
        ]);

        return $token;
    }

    /** Sign-up token for a verified Google account; name and email come from Google, not the browser. */
    public function createGoogleToken(array $google): string
    {
        $token = Str::random(48);
        DB::table('signup_tokens')->insert([
            'token_hash' => hash('sha256', $token), 'google_sub' => $google['sub'],
            'prefill' => json_encode(['email' => $google['email'], 'first_name' => $google['given_name'], 'last_name' => $google['family_name']]),
            'expires_at' => now()->addSeconds(config('otp.signup_token_ttl_seconds')),
        ]);

        return $token;
    }

    /** @param array{first_name: string, last_name: string, country_iso2: string, email?: ?string, marketing_opt_in?: bool} $data */
    public function complete(string $signupToken, array $data, ?string $ip): User
    {
        return DB::transaction(function () use ($signupToken, $data, $ip) {
            $row = DB::table('signup_tokens')->where('token_hash', hash('sha256', $signupToken))->lockForUpdate()->first();
            if (! $row || $row->consumed_at !== null || Carbon::parse($row->expires_at)->isPast()) {
                throw new ApiException(401, 'signup_expired', 'Your sign-up session has expired. Please verify your number again.');
            }
            $google = $row->google_sub ? json_decode($row->prefill, true) + ['sub' => $row->google_sub] : null;
            if ($row->phone_e164 && User::query()->where('phone_e164', $row->phone_e164)->exists()) {
                throw new ApiException(409, 'phone_in_use', 'An account with this number already exists. Please sign in.');
            }
            if ($google && DB::table('social_accounts')->where(['provider' => 'google', 'provider_user_id' => $google['sub']])->exists()) {
                throw new ApiException(409, 'google_in_use', 'This Google account is already linked. Please sign in.');
            }
            $email = $google['email'] ?? ($data['email'] ?? null);
            if ($email && User::query()->where('email', $email)->exists()) {
                throw new ApiException(409, 'email_in_use', 'An account already uses this email. Please sign in with your mobile number.');
            }
            DB::table('signup_tokens')->where('token_hash', $row->token_hash)->update(['consumed_at' => now(), 'updated_at' => now()]);

            $countryId = DB::table('countries')->where('iso2', $data['country_iso2'])->where('is_source', true)->value('id')
                ?? DB::table('countries')->where('iso2', $data['country_iso2'])->value('id');
            $now = now();
            $user = User::query()->forceCreate([
                'public_id' => (string) Str::ulid(), 'type' => 'student', 'status' => 'active',
                'phone_e164' => $row->phone_e164, 'phone_verified_at' => $row->phone_e164 ? $now : null,
                'email' => $email, 'email_verified_at' => $google ? $now : null,
                'first_name' => $data['first_name'], 'last_name' => $data['last_name'],
                'country_id' => $countryId, 'timezone' => self::TIMEZONES[$data['country_iso2']] ?? 'UTC',
                'marketing_opt_in' => (bool) ($data['marketing_opt_in'] ?? false),
                'terms_accepted_at' => $now, 'privacy_version' => config('legal.privacy_version'),
            ]);
            $user->assignRole('student');
            if ($google) {
                DB::table('social_accounts')->insert(['user_id' => $user->id, 'provider' => 'google', 'provider_user_id' => $google['sub'], 'email' => $email]);
            }

            $consents = [
                ['type' => 'terms', 'version' => config('legal.terms_version'), 'granted' => true],
                ['type' => 'privacy', 'version' => config('legal.privacy_version'), 'granted' => true],
                ['type' => 'ai_processing', 'version' => config('legal.ai_processing_version'), 'granted' => true],
                ['type' => 'marketing', 'version' => config('legal.privacy_version'), 'granted' => (bool) ($data['marketing_opt_in'] ?? false)],
            ];
            DB::table('consents')->insert(array_map(fn ($c) => $c + ['user_id' => $user->id, 'ip' => $ip], $consents));

            $this->grantFreeDemo($user, $google['sub'] ?? null);

            return $user->refresh();
        });
    }

    /**
     * One free 4-question demo per account (M-2, M-3). The claim key (verified phone, or Google account) outlives the
     * account, so deleting and re-creating an account with the same number or Google account gets no second demo.
     */
    private function grantFreeDemo(User $user, ?string $googleSub = null): void
    {
        $key = $user->phone_e164 ? Pepper::phoneHash($user->phone_e164) : Pepper::hmac('google:'.$googleSub);
        $claimed = DB::table('free_demo_claims')->insertOrIgnore(['claim_hash' => $key, 'user_id' => $user->id]);
        if ($claimed !== 1) {
            return;
        }
        DB::table('credit_ledger')->insert([
            'public_id' => (string) Str::ulid(), 'user_id' => $user->id, 'credit_type' => 'demo', 'delta' => 1,
            'reason' => 'free_demo', 'idempotency_key' => "free_demo:user:{$user->id}",
        ]);
    }
}
