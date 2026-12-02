<?php

namespace App\Http\Controllers;

use App\Auth\Google\GoogleIdTokenVerifier;
use App\Auth\Otp\OtpService;
use App\Auth\Pepper;
use App\Auth\PhoneNumbers;
use App\Auth\ReauthService;
use App\Auth\TokenService;
use App\Exceptions\ApiException;
use App\Http\Resources\ApplicationProfileResource;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * The student's own account (docs/spec/04 §3.1 ACC-6, ACC-7, ACC-9, ACC-10; 03 §5 sensitive actions).
 */
class AccountController extends Controller
{
    public function __construct(private readonly OtpService $otp, private readonly ReauthService $reauth, private readonly TokenService $tokens) {}

    /* ---------- re-authentication ---------- */

    public function reauthOtpRequest(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user->phone_e164) {
            throw new ApiException(422, 'no_phone', 'Your account has no phone number. Confirm with Google instead.');
        }

        return response()->json(['data' => $this->otp->request($user->phone_e164, 'sms', $request->ip(), 'reauth', $user->id)], 202);
    }

    public function reauthOtpVerify(Request $request): JsonResponse
    {
        $data = $request->validate(['challenge_id' => ['required', 'string', 'size:26'], 'code' => ['required', 'string', 'regex:/^[0-9]{6}$/']]);
        $this->otp->verify($data['challenge_id'], $data['code'], 'reauth', $request->user()->id);

        return response()->json(['data' => $this->reauth->grant($request->user(), 'otp')]);
    }

    public function reauthGoogle(Request $request, GoogleIdTokenVerifier $google): JsonResponse
    {
        $data = $request->validate(['id_token' => ['required', 'string', 'max:4096'], 'nonce' => ['required', 'string', 'min:16', 'max:128']]);
        $g = $google->verify($data['id_token'], $data['nonce']);
        $linked = DB::table('social_accounts')->where(['user_id' => $request->user()->id, 'provider' => 'google', 'provider_user_id' => $g['sub']])->exists();
        if (! $linked) {
            throw new ApiException(403, 'google_mismatch', 'That isn\'t the Google account linked to your profile.');
        }

        return response()->json(['data' => $this->reauth->grant($request->user(), 'google')]);
    }

    /* ---------- sessions (ACC-9) ---------- */

    public function sessions(Request $request): JsonResponse
    {
        $current = $this->currentFamily($request);
        $rows = DB::table('refresh_tokens')->where('user_id', $request->user()->id)->where('audience', 'student')
            ->whereNull('revoked_at')->where('expires_at', '>', now())->orderByDesc('created_at')->get()->unique('family_id');

        return response()->json(['data' => $rows->map(fn ($r) => [
            'id' => $r->family_id, 'device' => self::device($r->user_agent, $r->device_name), 'ip' => $r->ip,
            'last_active_at' => Carbon::parse($r->created_at)->toIso8601ZuluString(), 'current' => $r->family_id === $current,
        ])->values()]);
    }

    public function revokeSession(Request $request, string $id): Response
    {
        $owned = DB::table('refresh_tokens')->where(['user_id' => $request->user()->id, 'family_id' => $id])->exists();
        abort_unless($owned, 404);
        $this->tokens->revokeFamily($id);

        return response()->noContent();
    }

    /* ---------- phone (ACC-6 add, ACC-7 change) ---------- */

    public function phoneRequest(Request $request): JsonResponse
    {
        $data = $request->validate(['phone' => ['required', 'string', 'max:32'], 'country_iso2' => ['nullable', 'string', 'size:2']]);
        $user = $request->user();
        $phone = PhoneNumbers::normalise($data['phone'], $data['country_iso2'] ?? null);
        if ($phone === $user->phone_e164) {
            throw new ApiException(422, 'same_phone', 'That\'s already your number.');
        }
        $this->assertPhoneFree($phone, $user);

        return response()->json(['data' => $this->otp->request($phone, 'sms', $request->ip(), $user->phone_e164 ? 'change_phone' : 'link_phone', $user->id)], 202);
    }

    public function phoneVerify(Request $request): JsonResponse
    {
        $data = $request->validate(['challenge_id' => ['required', 'string', 'size:26'], 'code' => ['required', 'string', 'regex:/^[0-9]{6}$/'],
            'reauth_token' => ['nullable', 'string', 'max:100']]);
        $user = $request->user();
        $changing = $user->phone_e164 !== null;
        if ($changing) {
            $this->reauth->consume($user, $data['reauth_token'] ?? null);   // confirmed on the old number (or Google) first
        }
        $phone = $this->otp->verify($data['challenge_id'], $data['code'], $changing ? 'change_phone' : 'link_phone', $user->id);
        DB::transaction(function () use ($user, $phone, $changing, $request) {
            $this->assertPhoneFree($phone, $user);
            $old = $user->phone_e164;
            $user->forceFill(['phone_e164' => $phone, 'phone_verified_at' => now()])->save();
            // The new number can't be used later to claim another free demo either.
            DB::table('free_demo_claims')->insertOrIgnore(['claim_hash' => Pepper::phoneHash($phone), 'user_id' => $user->id]);
            Audit::log($changing ? 'account.phone_changed' : 'account.phone_added', $user->id, 'student', 'user', $user->id, null,
                $old ? ['phone' => PhoneNumbers::mask($old)] : null, ['phone' => PhoneNumbers::mask($phone)]);
            if ($changing) {
                $this->revokeOtherSessions($request);   // ACC-7: all other sessions end after a phone change
            }
        });

        return response()->json(['data' => new UserResource($user->refresh())]);
    }

    /* ---------- Google (ACC-6 link, unlink) ---------- */

    public function googleLink(Request $request, GoogleIdTokenVerifier $google): JsonResponse
    {
        $data = $request->validate(['id_token' => ['required', 'string', 'max:4096'], 'nonce' => ['required', 'string', 'min:16', 'max:128']]);
        $user = $request->user();
        $g = $google->verify($data['id_token'], $data['nonce']);
        if (DB::table('social_accounts')->where(['provider' => 'google', 'provider_user_id' => $g['sub']])->exists()) {
            throw new ApiException(409, 'google_in_use', 'This Google account is already linked to an account.');
        }
        if (DB::table('social_accounts')->where(['user_id' => $user->id, 'provider' => 'google'])->exists()) {
            throw new ApiException(409, 'google_already_linked', 'A Google account is already linked. Unlink it first.');
        }
        DB::transaction(function () use ($user, $g) {
            DB::table('social_accounts')->insert(['user_id' => $user->id, 'provider' => 'google', 'provider_user_id' => $g['sub'], 'email' => $g['email']]);
            if (! $user->email && ! User::query()->where('email', $g['email'])->exists()) {
                $user->forceFill(['email' => $g['email'], 'email_verified_at' => now()])->save();
            }
            DB::table('free_demo_claims')->insertOrIgnore(['claim_hash' => Pepper::hmac('google:'.$g['sub']), 'user_id' => $user->id]);
            Audit::log('account.google_linked', $user->id, 'student', 'user', $user->id);
        });

        return response()->json(['data' => new UserResource($user->refresh())]);
    }

    public function googleUnlink(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! DB::table('social_accounts')->where(['user_id' => $user->id, 'provider' => 'google'])->exists()) {
            throw new ApiException(404, 'google_not_linked', 'No Google account is linked.');
        }
        if (! $user->phone_verified_at) {
            throw new ApiException(422, 'last_sign_in_method', 'Add a phone number first. You need at least one way to sign in.');
        }
        $this->reauth->consume($user, $request->header('X-Reauth-Token'));
        DB::table('social_accounts')->where(['user_id' => $user->id, 'provider' => 'google'])->delete();
        Audit::log('account.google_unlinked', $user->id, 'student', 'user', $user->id);

        return response()->json(['data' => new UserResource($user->refresh())]);
    }

    /* ---------- data export and deletion (ACC-10) ---------- */

    public function export(Request $request): JsonResponse
    {
        $user = $request->user();
        $this->reauth->consume($user, $request->header('X-Reauth-Token'));
        Audit::log('account.exported', $user->id, 'student', 'user', $user->id);
        $payload = [
            'exported_at' => now()->toIso8601ZuluString(),
            'account' => (new UserResource($user))->resolve($request),
            'consents' => DB::table('consents')->where('user_id', $user->id)->orderBy('created_at')->get(['type', 'version', 'granted', 'created_at']),
            'application_profiles' => ApplicationProfileResource::collection($user->applicationProfiles()->get())->resolve($request),
            'credits' => DB::table('credit_ledger')->where('user_id', $user->id)->orderBy('created_at')
                ->get(['credit_type', 'delta', 'reason', 'expires_at', 'created_at']),
            'consultancies' => DB::table('student_consultancy_links as l')->join('consultancies as c', 'c.id', '=', 'l.consultancy_id')->where('l.student_id', $user->id)
                ->orderBy('l.started_at')->get(['c.name', 'l.status', 'l.share_history', 'l.share_recordings', 'l.started_at', 'l.ended_at']),
            // Notes a consultancy wrote about you are personal data about you, so they are part of your export.
            'consultancy_notes' => DB::table('counsellor_notes as n')->join('consultancies as c', 'c.id', '=', 'n.consultancy_id')->where('n.student_id', $user->id)
                ->whereNull('n.deleted_at')->orderBy('n.created_at')->get(['c.name as consultancy', 'n.body', 'n.created_at']),
            'note' => 'Interview sessions, recordings and reports are added to this export when they are stored on our servers (Phase 3).',
        ];

        return response()->json($payload, 200, ['Content-Disposition' => 'attachment; filename="interviewready-my-data.json"']);
    }

    public function destroy(Request $request): Response
    {
        $user = $request->user();
        $this->reauth->consume($user, $request->header('X-Reauth-Token'));
        DB::transaction(function () use ($user) {
            $this->tokens->revokeAll($user);
            $user->applicationProfiles()->delete();
            // Unlink sign-in methods now, so the phone or Google account can be used for a new account. The free-demo
            // claim stays, so a new account gets no second demo. Personal data is erased by users:erase-deleted.
            DB::table('social_accounts')->where('user_id', $user->id)->delete();
            $user->forceFill(['status' => 'deleted'])->save();
            $user->delete();
            Audit::log('account.deletion_requested', $user->id, 'student', 'user', $user->id);
        });

        return response()->noContent();
    }

    /* ---------- helpers ---------- */

    private function assertPhoneFree(string $phone, User $user): void
    {
        if (User::query()->where('phone_e164', $phone)->where('id', '<>', $user->id)->exists()) {
            throw new ApiException(409, 'phone_in_use', 'This number is already used by another account.');
        }
    }

    private function currentFamily(Request $request): ?string
    {
        $t = $request->user()->currentAccessToken();

        return $t instanceof PersonalAccessToken && str_starts_with($t->name, 'family:') ? substr($t->name, 7) : null;
    }

    private function revokeOtherSessions(Request $request): void
    {
        $current = $this->currentFamily($request);
        DB::table('refresh_tokens')->where('user_id', $request->user()->id)->whereNull('revoked_at')->distinct()->pluck('family_id')
            ->reject(fn ($f) => $f === $current)->each(fn ($f) => $this->tokens->revokeFamily($f));
    }

    private static function device(?string $ua, ?string $name): string
    {
        $ua = (string) $ua;
        $browser = match (true) {
            str_contains($ua, 'Edg/') => 'Edge', str_contains($ua, 'Chrome/') => 'Chrome', str_contains($ua, 'Firefox/') => 'Firefox',
            str_contains($ua, 'Safari/') => 'Safari', default => $name ? ucfirst($name) : 'Browser',
        };
        $os = match (true) {
            str_contains($ua, 'Android') => 'Android', str_contains($ua, 'iPhone') || str_contains($ua, 'iPad') => 'iOS',
            str_contains($ua, 'Windows') => 'Windows', str_contains($ua, 'Mac OS') => 'macOS', str_contains($ua, 'Linux') => 'Linux', default => null,
        };

        return $os ? "{$browser} on {$os}" : $browser;
    }
}
