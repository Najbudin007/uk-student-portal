<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Partner\Memberships;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Partner routes (11 §3): a partner-audience token held by an active consultancy user with MFA, who is still an
 * active member of the token's consultancy, and that consultancy is approved. Puts the membership on the request
 * ('partner') and points row-level security at the tenant for the rest of the request.
 */
class EnsurePartner
{
    public function __construct(private Memberships $memberships) {}

    public function handle(Request $request, Closure $next): Response
    {
        $u = $request->user();
        abort_unless($u && $u->type === 'consultancy_user' && $u->status === 'active' && $u->mfa_enabled_at !== null && $u->tokenCan('partner'), 403, 'Consultancy portal access only.');
        $token = $u->currentAccessToken();
        $cid = null;
        foreach ($token instanceof PersonalAccessToken ? (array) $token->abilities : [] as $a) {
            if (preg_match('/^cid:(\d+)$/', (string) $a, $m)) {
                $cid = (int) $m[1];
            }
        }
        $all = $this->memberships->of((int) $u->id, approvedOnly: false);
        $member = $cid ? $all->firstWhere('consultancy_id', $cid) : null;
        if (! $member) {
            throw new ApiException(403, 'not_a_member', 'You are no longer on this consultancy\'s team.');
        }
        if ($member->consultancy_status !== 'approved') {
            throw new ApiException(403, 'consultancy_suspended', 'This consultancy\'s access is paused. Contact InterviewReady support.');
        }
        $request->attributes->set('partner', $member);
        $request->attributes->set('partner_memberships', $all->where('consultancy_status', 'approved')->values());

        Memberships::scopeTo($cid);
        try {
            return $next($request);
        } finally {
            try {
                Memberships::scopeTo(null);
            } catch (\Throwable) {
                // The connection is in a failed transaction; the setting ends with it. Don't mask the original error.
            }
        }
    }
}
