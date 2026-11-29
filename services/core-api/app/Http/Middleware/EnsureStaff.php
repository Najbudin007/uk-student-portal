<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Admin routes: an admin-audience token held by an active staff member with MFA enabled. */
class EnsureStaff
{
    public function handle(Request $request, Closure $next): Response
    {
        $u = $request->user();
        abort_unless($u && $u->type === 'staff' && $u->status === 'active' && $u->mfa_enabled_at !== null && $u->tokenCan('admin'), 403, 'Staff access only.');

        return $next($request);
    }
}
