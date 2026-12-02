<?php

use App\Exceptions\ApiException;
use App\Http\Middleware\AssignRequestId;
use App\Http\Middleware\EnsurePartner;
use App\Http\Middleware\EnsureStaff;
use App\Http\Middleware\PartnerRole;
use App\Http\Middleware\StaffCan;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Http\Middleware\CheckAbilities;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** docs/spec/01 §3 error envelope: {"error": {"code", "message", "details", "trace_id"}}. */
$error = function (Request $request, int $status, string $code, string $message, array $details = [], array $headers = []): JsonResponse {
    return response()->json(['error' => [
        'code' => $code, 'message' => $message, 'details' => (object) $details,
        'trace_id' => $request->attributes->get('request_id'),
    ]], $status, $headers);
};

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        apiPrefix: 'api/v1',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->prepend(AssignRequestId::class);
        $middleware->alias(['abilities' => CheckAbilities::class, 'staff' => EnsureStaff::class, 'staff.can' => StaffCan::class,
            'partner' => EnsurePartner::class, 'partner.role' => PartnerRole::class]);
        // The web BFF calls core-api server-to-server and forwards the student's IP in X-Forwarded-For.
        // Only trusted proxies may set it, otherwise per-IP limits could be bypassed (docs/spec/01 §2.6).
        $middleware->trustProxies(at: array_filter(explode(',', (string) env('TRUSTED_PROXIES', '127.0.0.1,::1'))));
    })
    ->withExceptions(function (Exceptions $exceptions) use ($error) {
        $exceptions->shouldRenderJsonWhen(fn (Request $r) => $r->is('api/*') || $r->expectsJson());
        $exceptions->render(function (Throwable $e, Request $r) use ($error) {
            if (! ($r->is('api/*') || $r->expectsJson())) {
                return null;
            }

            return match (true) {
                $e instanceof ApiException => $error($r, $e->status, $e->errorCode, $e->getMessage(), $e->details, $e->headers),
                $e instanceof ValidationException => $error($r, 422, 'validation_failed', 'The given data was invalid.', $e->errors()),
                $e instanceof AuthenticationException => $error($r, 401, 'unauthenticated', 'Please sign in.'),
                $e instanceof ThrottleRequestsException => $error($r, 429, 'rate_limited', 'Too many requests. Please wait and try again.',
                    ['retry_after' => (int) ($e->getHeaders()['Retry-After'] ?? 60)], $e->getHeaders()),
                $e instanceof ModelNotFoundException, $e instanceof NotFoundHttpException => $error($r, 404, 'not_found', 'Not found.'),
                $e instanceof HttpExceptionInterface => $error($r, $e->getStatusCode(), match ($e->getStatusCode()) {
                    400 => 'bad_request', 403 => 'forbidden', 405 => 'method_not_allowed', 409 => 'conflict', 404 => 'not_found', default => 'http_error',
                }, $e->getMessage() ?: 'Request failed.', [], $e->getHeaders()),
                default => config('app.debug') ? null : $error($r, 500, 'server_error', 'Something went wrong. Please try again.'),
            };
        });
    })->create();
