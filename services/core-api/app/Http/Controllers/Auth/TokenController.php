<?php

namespace App\Http\Controllers\Auth;

use App\Auth\TokenService;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class TokenController extends Controller
{
    public function __construct(private readonly TokenService $tokens) {}

    public function refresh(Request $request): JsonResponse
    {
        $data = $request->validate(['refresh_token' => ['required', 'string', 'max:200']]);
        ['user' => $user, 'tokens' => $tokens] = $this->tokens->refresh($data['refresh_token']);

        return response()->json(['data' => ['user' => new UserResource($user), 'tokens' => $tokens]]);
    }

    public function logout(Request $request): Response
    {
        $data = $request->validate(['all_devices' => ['nullable', 'boolean']]);
        $user = $request->user();
        ($data['all_devices'] ?? false) ? $this->tokens->revokeAll($user) : $this->tokens->revokeCurrent($user);

        return response()->noContent();
    }
}
