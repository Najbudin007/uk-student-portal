<?php

namespace App\Http\Controllers\Auth;

use App\Auth\Captcha;
use App\Auth\Otp\OtpService;
use App\Auth\PhoneNumbers;
use App\Auth\SignupService;
use App\Auth\TokenService;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Phone OTP sign-in and sign-up (docs/spec/04 §3.2–3.5). */
class OtpController extends Controller
{
    public function __construct(private readonly OtpService $otp) {}

    public function request(Request $request): JsonResponse
    {
        $data = $request->validate([
            'phone' => ['required', 'string', 'max:32'],
            'country_iso2' => ['nullable', 'string', 'size:2'],
            'channel' => ['nullable', Rule::in(['sms', 'whatsapp'])],
            'captcha_token' => ['nullable', 'string', 'max:4096'],
        ]);
        $phone = PhoneNumbers::normalise($data['phone'], $data['country_iso2'] ?? null);
        Captcha::check($request->ip(), $data['captcha_token'] ?? null);

        // Same response whether or not the number is registered (no account enumeration).
        return response()->json(['data' => $this->otp->request($phone, $data['channel'] ?? 'sms', $request->ip())], 202);
    }

    public function resend(Request $request): JsonResponse
    {
        $data = $request->validate(['challenge_id' => ['required', 'string', 'size:26'], 'channel' => ['nullable', Rule::in(['sms', 'whatsapp'])]]);

        return response()->json(['data' => $this->otp->resend($data['challenge_id'], $data['channel'] ?? null)], 202);
    }

    public function verify(Request $request, SignupService $signup, TokenService $tokens): JsonResponse
    {
        $data = $request->validate([
            'challenge_id' => ['required', 'string', 'size:26'],
            'code' => ['required', 'string', 'regex:/^[0-9]{6}$/'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);
        $phone = $this->otp->verify($data['challenge_id'], $data['code']);
        $user = User::query()->where('phone_e164', $phone)->first();
        if (! $user) {
            return response()->json(['data' => ['is_new_user' => true, 'signup_token' => $signup->createToken($phone),
                'signup_expires_in' => config('otp.signup_token_ttl_seconds')]]);
        }
        if ($user->status !== 'active') {
            abort(403, 'This account is not active. Please contact support.');
        }

        return response()->json(['data' => ['is_new_user' => false, 'user' => new UserResource($user),
            'tokens' => $tokens->issue($user, $data['device_name'] ?? null)]]);
    }
}
