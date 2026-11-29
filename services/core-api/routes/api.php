<?php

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
    Route::post('logout', [TokenController::class, 'logout'])->middleware('auth:api');
});

Route::middleware(['auth:api', 'throttle:api-user'])->group(function () {
    Route::get('me', [MeController::class, 'show']);
    Route::patch('me', [MeController::class, 'update']);
    Route::get('me/credits', [MeController::class, 'credits']);
    Route::apiResource('me/application-profiles', ApplicationProfileController::class)->parameters(['application-profiles' => 'id']);
});
