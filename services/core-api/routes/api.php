<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\Admin\AdminAuthController;
use App\Http\Controllers\ApplicationProfileController;
use App\Http\Controllers\Auth\GoogleController;
use App\Http\Controllers\Auth\OtpController;
use App\Http\Controllers\Auth\SignupController;
use App\Http\Controllers\Auth\TokenController;
use App\Http\Controllers\MeController;
use Illuminate\Support\Facades\Route;

/*
| Public API under /api/v1 (docs/spec/01 §3). Liveness: GET /up.
| Phase 1: student phone sign-in, tokens, account, credits, application profiles.
*/

Route::prefix('auth')->group(function () {
    Route::post('otp/request', [OtpController::class, 'request'])->middleware('throttle:otp-ip');
    Route::post('otp/resend', [OtpController::class, 'resend'])->middleware('throttle:otp-ip');
    Route::post('otp/verify', [OtpController::class, 'verify'])->middleware('throttle:auth-ip');
    Route::post('oauth/google/token', [GoogleController::class, 'token'])->middleware('throttle:auth-ip');
    Route::post('signup/complete', [SignupController::class, 'complete'])->middleware('throttle:auth-ip');
    Route::post('refresh', [TokenController::class, 'refresh'])->middleware('throttle:auth-ip');
    Route::post('logout', [TokenController::class, 'logout'])->middleware(['auth:api', 'abilities:student']);
});

// Student tokens only (ability 'student'); a staff token can't act as a student.
Route::middleware(['auth:api', 'abilities:student', 'throttle:api-user'])->group(function () {
    Route::get('me', [MeController::class, 'show']);
    Route::patch('me', [MeController::class, 'update']);
    Route::get('me/credits', [MeController::class, 'credits']);
    Route::delete('me', [AccountController::class, 'destroy']);
    Route::get('me/export', [AccountController::class, 'export']);
    Route::get('me/sessions', [AccountController::class, 'sessions']);
    Route::delete('me/sessions/{id}', [AccountController::class, 'revokeSession']);
    Route::post('me/reauth/otp/request', [AccountController::class, 'reauthOtpRequest'])->middleware('throttle:otp-ip');
    Route::post('me/reauth/otp/verify', [AccountController::class, 'reauthOtpVerify']);
    Route::post('me/reauth/google', [AccountController::class, 'reauthGoogle']);
    Route::post('me/phone/otp/request', [AccountController::class, 'phoneRequest'])->middleware('throttle:otp-ip');
    Route::post('me/phone/verify', [AccountController::class, 'phoneVerify']);
    Route::post('me/google/link', [AccountController::class, 'googleLink']);
    Route::delete('me/google', [AccountController::class, 'googleUnlink']);
    Route::apiResource('me/application-profiles', ApplicationProfileController::class)->parameters(['application-profiles' => 'id']);
});

// Staff (apps/admin). Separate audience: admin-ability tokens, MFA mandatory (docs/spec/03 §5).
Route::prefix('admin')->group(function () {
    Route::post('auth/login', [AdminAuthController::class, 'login'])->middleware('throttle:auth-ip');
    Route::post('auth/mfa', [AdminAuthController::class, 'mfa'])->middleware('throttle:auth-ip');
    Route::middleware(['auth:admin', 'staff', 'throttle:admin-user'])->group(function () {
        Route::get('me', [AdminAuthController::class, 'me']);
        Route::post('auth/logout', [AdminAuthController::class, 'logout']);
    });
});
