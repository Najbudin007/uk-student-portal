<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** `staff.can:perm_a|perm_b`: the staff member needs at least one of these admin-guard permissions (12 §11.1). */
class StaffCan
{
    public function handle(Request $request, Closure $next, string $permissions): Response
    {
        $user = $request->user();
        foreach (explode('|', $permissions) as $p) {
            if ($user && $user->hasPermissionTo($p, 'admin')) {
                return $next($request);
            }
        }
        abort(403, 'You do not have permission to do this.');
    }
}
