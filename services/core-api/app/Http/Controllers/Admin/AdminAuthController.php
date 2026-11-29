<?php

namespace App\Http\Controllers\Admin;

use App\Auth\Staff\StaffAuthService;
use App\Auth\TokenService;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Staff sign-in under /api/v1/admin/auth (separate audience from students, docs/spec/03 §5). */
class AdminAuthController extends Controller
{
    public function login(Request $request, StaffAuthService $auth): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email', 'max:191'], 'password' => ['required', 'string', 'max:200']]);

        return response()->json(['data' => $auth->password($data['email'], $data['password'])]);
    }

    public function mfa(Request $request, StaffAuthService $auth): JsonResponse
    {
        $data = $request->validate(['mfa_token' => ['required', 'string', 'max:100'], 'code' => ['required', 'string', 'regex:/^[0-9]{6}$/']]);
        ['user' => $user, 'tokens' => $tokens] = $auth->mfa($data['mfa_token'], $data['code']);

        return response()->json(['data' => ['user' => $this->staff($user), 'tokens' => $tokens]]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->staff($request->user())]);
    }

    public function logout(Request $request, TokenService $tokens): Response
    {
        $tokens->revokeCurrent($request->user());
        Audit::log('staff.signed_out', $request->user()->id, 'staff', 'user', $request->user()->id);

        return response()->noContent();
    }

    /** @return array<string, mixed> */
    private function staff(User $u): array
    {
        return [
            'id' => $u->public_id, 'email' => $u->email, 'first_name' => $u->first_name, 'last_name' => $u->last_name,
            'roles' => $u->getRoleNames()->values()->all(),
            'permissions' => $u->getAllPermissions()->pluck('name')->sort()->values()->all(),
        ];
    }
}
