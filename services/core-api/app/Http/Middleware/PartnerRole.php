<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** `partner.role:consultancy_owner|consultancy_counsellor`: the member's role in the active consultancy (11 §3.1). */
class PartnerRole
{
    public function handle(Request $request, Closure $next, string $roles): Response
    {
        $member = $request->attributes->get('partner');
        if (! $member || ! in_array($member->role, explode('|', $roles), true)) {
            throw new ApiException(403, 'forbidden', 'Your role in this consultancy can\'t do this.');
        }

        return $next($request);
    }
}
