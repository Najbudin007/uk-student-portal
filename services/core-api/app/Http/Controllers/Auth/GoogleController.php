<?php

namespace App\Http\Controllers\Auth;

use App\Auth\Google\GoogleIdTokenVerifier;
use App\Auth\SignupService;
use App\Auth\TokenService;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** POST /auth/oauth/google/token (docs/spec/04 §3.2–3.3): sign in or start sign-up with a Google ID token. */
class GoogleController extends Controller
{
    public function token(Request $request, GoogleIdTokenVerifier $google, SignupService $signup, TokenService $tokens): JsonResponse
    {
        $data = $request->validate([
            'id_token' => ['required', 'string', 'max:4096'],
            'nonce' => ['required', 'string', 'min:16', 'max:128'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);
        $g = $google->verify($data['id_token'], $data['nonce']);

        $user = User::query()->whereIn('id', DB::table('social_accounts')->where(['provider' => 'google', 'provider_user_id' => $g['sub']])->select('user_id'))->first()
            // Link only to an account whose email is already verified (docs/spec/03 §5).
            ?? tap(User::query()->where('email', $g['email'])->whereNotNull('email_verified_at')->first(), function (?User $u) use ($g) {
                if ($u) {
                    DB::table('social_accounts')->insert(['user_id' => $u->id, 'provider' => 'google', 'provider_user_id' => $g['sub'], 'email' => $g['email']]);
                }
            });

        if (! $user) {
            return response()->json(['data' => [
                'is_new_user' => true,
                'signup_token' => $signup->createGoogleToken($g),
                'signup_expires_in' => config('otp.signup_token_ttl_seconds'),
                'prefill' => ['first_name' => $g['given_name'], 'last_name' => $g['family_name'], 'email' => $g['email']],
            ]]);
        }
        if ($user->status !== 'active') {
            abort(403, 'This account is not active. Please contact support.');
        }

        return response()->json(['data' => ['is_new_user' => false, 'user' => new UserResource($user),
            'tokens' => $tokens->issue($user, $data['device_name'] ?? null)]]);
    }
}
