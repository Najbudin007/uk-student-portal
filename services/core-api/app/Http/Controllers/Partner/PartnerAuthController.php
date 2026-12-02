<?php

namespace App\Http\Controllers\Partner;

use App\Auth\Staff\StaffAuthService;
use App\Auth\TokenService;
use App\Exceptions\ApiException;
use App\Http\Controllers\ConsultancyLinkController;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Partner\TeamInvites;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rules\Password;

/** Consultancy portal sign-in under /api/v1/partner/auth: invite-only, email + password + mandatory TOTP (11 §2). */
class PartnerAuthController extends Controller
{
    public function login(Request $request, StaffAuthService $auth): JsonResponse
    {
        $d = $request->validate(['email' => ['required', 'email', 'max:191'], 'password' => ['required', 'string', 'max:200']]);

        return response()->json(['data' => $auth->password($d['email'], $d['password'], 'consultancy_user')]);
    }

    public function mfa(Request $request, StaffAuthService $auth): JsonResponse
    {
        $d = $request->validate(['mfa_token' => ['required', 'string', 'max:100'], 'code' => ['required', 'string', 'regex:/^[0-9]{6}$/'],
            'consultancy' => ['nullable', 'string', 'size:26']]);
        ['user' => $user, 'tokens' => $tokens] = $auth->mfa($d['mfa_token'], $d['code'], $d['consultancy'] ?? null, 'consultancy_user');

        return response()->json(['data' => ['tokens' => $tokens, 'user' => ['id' => $user->public_id, 'email' => $user->email]]]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->present($request)]);
    }

    /** Act for another consultancy the user belongs to: a new token family bound to it; the old one is revoked. */
    public function switch(Request $request, TokenService $tokens): JsonResponse
    {
        $d = $request->validate(['consultancy' => ['required', 'string', 'size:26']]);
        $m = $request->attributes->get('partner_memberships')->firstWhere('consultancy_public_id', $d['consultancy'])
            ?? throw new ApiException(404, 'not_found', 'Not found.');
        $user = $request->user();
        $tokens->revokeCurrent($user);
        Audit::log('partner.switched_consultancy', $user->id, 'partner', 'consultancy', (int) $m->consultancy_id);

        return response()->json(['data' => ['tokens' => $tokens->issue($user, 'partner', null, 'partner', null, (int) $m->consultancy_id)]]);
    }

    public function logout(Request $request, TokenService $tokens): Response
    {
        $tokens->revokeCurrent($request->user());
        Audit::log('partner.signed_out', $request->user()->id, 'partner', 'user', $request->user()->id);

        return response()->noContent();
    }

    /** Before accepting: who invited you, as what, and whether you already have a portal account. */
    public function invite(string $token, TeamInvites $invites): JsonResponse
    {
        $i = $invites->open($token);

        return response()->json(['data' => ['consultancy' => $i->consultancy_name, 'email' => $i->email, 'role' => $i->role,
            'role_label' => TeamInvites::roleLabel($i->role), 'expires_at' => $i->expires_at,
            'has_account' => User::query()->where(['email' => $i->email, 'type' => 'consultancy_user'])->whereNull('deleted_at')->exists()]]);
    }

    public function acceptInvite(Request $request, string $token, TeamInvites $invites): JsonResponse
    {
        $d = $request->validate([
            'first_name' => ['nullable', 'string', 'max:100'], 'last_name' => ['nullable', 'string', 'max:100'],
            'password' => ['required', 'string', 'max:200', Password::min(12)->letters()->numbers()],
            'terms' => ['required', 'accepted'],
        ]);
        $user = $invites->accept($token, $d);

        return response()->json(['data' => ['email' => $user->email, 'next' => 'sign_in']], 201);
    }

    /** @return array<string, mixed> */
    private function present(Request $request): array
    {
        $u = $request->user();
        $m = $request->attributes->get('partner');

        return [
            'id' => $u->public_id, 'email' => $u->email, 'first_name' => $u->first_name, 'last_name' => $u->last_name,
            'role' => $m->role, 'role_label' => TeamInvites::roleLabel($m->role), 'member_id' => $m->member_public_id,
            'consultancy' => ['id' => $m->consultancy_public_id, 'name' => $m->consultancy_name,
                'logo_url' => ConsultancyLinkController::logoUrl($m->consultancy_public_id, $m->logo_path)],
            'memberships' => $request->attributes->get('partner_memberships')->map(fn ($x) => ['consultancy_id' => $x->consultancy_public_id,
                'name' => $x->consultancy_name, 'role' => $x->role])->values(),
        ];
    }
}
