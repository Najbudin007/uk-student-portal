<?php

namespace App\Http\Controllers\Auth;

use App\Auth\SignupService;
use App\Auth\TokenService;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SignupController extends Controller
{
    public function complete(Request $request, SignupService $signup, TokenService $tokens): JsonResponse
    {
        $data = $request->validate([
            'signup_token' => ['required', 'string', 'max:100'],
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            'country_iso2' => ['required', 'string', 'size:2', Rule::exists('countries', 'iso2')],
            'email' => ['nullable', 'email:rfc', 'max:191'],
            'accept_terms' => ['required', 'accepted'],
            'accept_ai_processing' => ['required', 'accepted'],
            'marketing_opt_in' => ['nullable', 'boolean'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ], [
            'accept_terms.accepted' => 'You need to accept the Terms and Privacy Policy to continue.',
            'accept_ai_processing.accepted' => 'Feedback on your answers needs AI processing. Please agree to continue.',
        ]);
        $user = $signup->complete($data['signup_token'], $data, $request->ip());

        return response()->json(['data' => ['user' => new UserResource($user), 'tokens' => $tokens->issue($user, $data['device_name'] ?? null)]], 201);
    }
}
