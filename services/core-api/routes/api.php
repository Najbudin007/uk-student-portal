<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\Admin\AdminAuthController;
use App\Http\Controllers\Admin\CalibrationController;
use App\Http\Controllers\Admin\ContentController;
use App\Http\Controllers\Admin\PatternController;
use App\Http\Controllers\Admin\ReviewController;
use App\Http\Controllers\Admin\StudentController;
use App\Http\Controllers\Admin\TenantController;
use App\Http\Controllers\ApplicationProfileController;
use App\Http\Controllers\Auth\GoogleController;
use App\Http\Controllers\Auth\OtpController;
use App\Http\Controllers\Auth\SignupController;
use App\Http\Controllers\Auth\TokenController;
use App\Http\Controllers\ConsultancyLinkController;
use App\Http\Controllers\InterviewController;
use App\Http\Controllers\MeController;
use App\Http\Controllers\Partner\PartnerAuthController;
use App\Http\Controllers\Partner\PartnerStudentController;
use App\Http\Controllers\Partner\PartnerTeamController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\PublicContentController;
use App\Http\Controllers\RecordingController;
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
    Route::get('me/progress', [InterviewController::class, 'progress']);
    Route::get('me/consultancy', [ConsultancyLinkController::class, 'show']);
    Route::get('consultancies/lookup', [ConsultancyLinkController::class, 'lookup'])->middleware('throttle:20,1');
    Route::post('me/consultancy', [ConsultancyLinkController::class, 'join'])->middleware('throttle:10,1');
    Route::delete('me/consultancy', [ConsultancyLinkController::class, 'leave']);

    // Interviews (docs/spec/12 §7-9). Every route checks the session belongs to this student (404 otherwise).
    Route::get('interview-templates', [InterviewController::class, 'templates']);
    Route::get('universities', [InterviewController::class, 'universities']);
    Route::post('university-requests', [InterviewController::class, 'requestUniversity'])->middleware('throttle:10,60');
    Route::get('me/university-requests', [InterviewController::class, 'myRequests']);
    Route::get('interviews', [InterviewController::class, 'index']);
    Route::post('interviews', [InterviewController::class, 'store'])->middleware('throttle:10,1');
    Route::get('interviews/{id}', [InterviewController::class, 'show']);
    Route::delete('interviews/{id}', [InterviewController::class, 'destroy']);
    Route::post('interviews/{id}/start', [InterviewController::class, 'start']);
    Route::post('interviews/{id}/questions/{position}/show', [InterviewController::class, 'showQuestion'])->whereNumber('position');
    Route::post('interviews/{id}/questions/{position}/answers', [InterviewController::class, 'beginAnswer'])->whereNumber('position');
    Route::post('interviews/{id}/answers/{answer}/upload-url', [InterviewController::class, 'uploadUrl']);
    Route::post('interviews/{id}/answers/{answer}/stop', [InterviewController::class, 'stopAnswer']);
    Route::post('interviews/{id}/answers/{answer}/complete', [InterviewController::class, 'completeAnswer']);
    Route::post('interviews/{id}/answers/{answer}/submit', [InterviewController::class, 'submitAttempt']);
    Route::post('interviews/{id}/tab-leave', [InterviewController::class, 'tabLeave']);
    Route::post('interviews/{id}/finish', [InterviewController::class, 'finish']);
    Route::post('interviews/{id}/retry-evaluation', [InterviewController::class, 'retryEvaluation'])->middleware('throttle:5,10');
    Route::get('interviews/{id}/report', [InterviewController::class, 'report']);
    Route::post('interviews/{id}/flag', [InterviewController::class, 'flag']);
    Route::get('interviews/{id}/answers/{answer}/recording', [InterviewController::class, 'recording']);
    Route::delete('interviews/{id}/answers/{answer}/recording', [InterviewController::class, 'deleteRecording']);
    Route::post('interviews/{id}/answers/{answer}/transcript-flag', [InterviewController::class, 'flagTranscript']);
    Route::delete('interviews/{id}/recordings', [InterviewController::class, 'deleteRecordings']);

    // Credits and eSewa (docs/spec/12 §10).
    Route::get('products', [PaymentController::class, 'products']);
    Route::get('orders', [PaymentController::class, 'index']);
    Route::post('orders', [PaymentController::class, 'store'])->middleware('throttle:10,1');
    Route::get('orders/{id}', [PaymentController::class, 'show']);
    Route::post('orders/{id}/check', [PaymentController::class, 'check'])->middleware('throttle:20,1');
    Route::post('payments/esewa/return', [PaymentController::class, 'esewaReturn'])->middleware('throttle:20,1');
});

// Public, read-only.
Route::get('public/guide', [PublicContentController::class, 'guide'])->middleware('throttle:60,1');

// Local-disk stand-ins for presigned storage URLs (RECORDINGS_DISK=local): the signature is the authorisation.
Route::put('recordings/{answer}/upload', [RecordingController::class, 'upload'])->name('recordings.upload')->middleware('signed:relative');
Route::get('recordings/{answer}', [RecordingController::class, 'read'])->name('recordings.read')->middleware('signed:relative');

// Staff (apps/admin). Separate audience: admin-ability tokens, MFA mandatory (docs/spec/03 §5).
Route::prefix('admin')->group(function () {
    Route::post('auth/login', [AdminAuthController::class, 'login'])->middleware('throttle:auth-ip');
    Route::post('auth/mfa', [AdminAuthController::class, 'mfa'])->middleware('throttle:auth-ip');
    Route::middleware(['auth:admin', 'staff', 'throttle:admin-user'])->group(function () {
        Route::get('me', [AdminAuthController::class, 'me']);
        Route::post('auth/logout', [AdminAuthController::class, 'logout']);

        Route::middleware('staff.can:evaluations.review')->group(function () {
            Route::get('reviews', [ReviewController::class, 'index']);
            Route::get('sessions/{id}', [ReviewController::class, 'show']);
            Route::get('sessions/{id}/answers/{answer}/recording', [ReviewController::class, 'recording']);
            Route::post('sessions/{id}/review', [ReviewController::class, 'review']);
            Route::post('sessions/{id}/retry-evaluation', [ReviewController::class, 'retry']);
            Route::get('calibration/items', [CalibrationController::class, 'items']);
            Route::post('calibration/items/{id}/score', [CalibrationController::class, 'score']);
        });
        Route::middleware('staff.can:ai_config.manage|evaluations.review')->group(function () {
            Route::post('calibration/items', [CalibrationController::class, 'storeItem']);
            Route::delete('calibration/items/{id}', [CalibrationController::class, 'destroyItem']);
            Route::get('calibration/runs', [CalibrationController::class, 'runs']);
            Route::get('calibration/runs/{id}', [CalibrationController::class, 'showRun']);
        });
        Route::post('calibration/runs', [CalibrationController::class, 'startRun'])->middleware('staff.can:ai_config.manage');
        Route::middleware('staff.can:question_sources.verify')->post('content/sources/{id}/verify', [ContentController::class, 'verifySource']);
        Route::middleware('staff.can:interview_content.manage|question_sources.verify')->group(function () {
            Route::get('content/sources', [ContentController::class, 'sources']);
            Route::get('content/topics', [ContentController::class, 'topics']);
            Route::get('content/questions', [ContentController::class, 'questions']);
            Route::get('content/templates', [ContentController::class, 'templates']);
        });
        Route::middleware('staff.can:interview_content.manage|question_sources.verify')->group(function () {
            Route::get('patterns', [PatternController::class, 'index']);
            Route::get('patterns/universities', [PatternController::class, 'universities']);
            Route::get('patterns/requests', [PatternController::class, 'requests']);
            Route::get('patterns/{id}', [PatternController::class, 'show']);
            Route::post('patterns/{id}/verify', [PatternController::class, 'verify']);
            Route::post('patterns/{id}/approve', [PatternController::class, 'approve']);
        });
        Route::middleware('staff.can:interview_content.manage')->group(function () {
            Route::post('patterns/universities', [PatternController::class, 'storeUniversity']);
            Route::post('patterns', [PatternController::class, 'store']);
            Route::put('patterns/{id}', [PatternController::class, 'update']);
            Route::post('patterns/{id}/sources', [PatternController::class, 'linkSource']);
            Route::post('patterns/{id}/submit', [PatternController::class, 'submit']);
            Route::post('patterns/{id}/archive', [PatternController::class, 'archive']);
            Route::post('patterns/requests/{id}', [PatternController::class, 'resolveRequest']);
            Route::post('content/sources', [ContentController::class, 'storeSource']);
            Route::patch('content/sources/{id}', [ContentController::class, 'updateSource']);
            Route::post('content/questions/{id}/status', [ContentController::class, 'setQuestionStatus']);
            Route::patch('content/questions/{id}', [ContentController::class, 'editQuestion']);
            Route::post('content/templates/{id}/status', [ContentController::class, 'setTemplateStatus']);
        });
        Route::middleware('staff.can:users.view_any')->group(function () {
            Route::get('students', [StudentController::class, 'index']);
            Route::get('students/{id}', [StudentController::class, 'show']);
        });
        Route::post('students/{id}/credits', [StudentController::class, 'adjustCredits'])->middleware('staff.can:credits.adjust');

        // Tenants and revenue (docs/spec/15 §2).
        Route::middleware('staff.can:consultancies.manage')->group(function () {
            Route::get('tenants', [TenantController::class, 'index']);
            Route::post('tenants', [TenantController::class, 'store']);
            Route::get('tenants/{id}', [TenantController::class, 'show']);
            Route::patch('tenants/{id}', [TenantController::class, 'update']);
            Route::post('tenants/{id}/status', [TenantController::class, 'setStatus']);
            Route::post('tenants/{id}/invite-code', [TenantController::class, 'regenerateCode']);
            Route::post('tenants/{id}/team-invites', [TenantController::class, 'inviteMember']);
            Route::delete('tenants/{id}/team-invites/{invite}', [TenantController::class, 'revokeInvite']);
        });
        Route::get('revenue', [TenantController::class, 'revenue'])->middleware('staff.can:revenue.view');
    });
});

// Consultancy portal (apps/partner, docs/spec/11 §8, docs/spec/15 §6). Separate audience: partner-ability tokens bound
// to one consultancy, MFA mandatory, invite-only. Billing is not built yet (pack prices D-5 undecided).
Route::get('consultancies/{id}/logo', [ConsultancyLinkController::class, 'logo'])->middleware('throttle:120,1');
Route::prefix('partner')->group(function () {
    Route::post('auth/login', [PartnerAuthController::class, 'login'])->middleware('throttle:auth-ip');
    Route::post('auth/mfa', [PartnerAuthController::class, 'mfa'])->middleware('throttle:auth-ip');
    Route::get('invites/{token}', [PartnerAuthController::class, 'invite'])->middleware('throttle:auth-ip');
    Route::post('invites/{token}/accept', [PartnerAuthController::class, 'acceptInvite'])->middleware('throttle:auth-ip');

    Route::middleware(['auth:partner', 'partner', 'throttle:partner-user'])->group(function () {
        Route::get('me', [PartnerAuthController::class, 'me']);
        Route::post('auth/logout', [PartnerAuthController::class, 'logout']);
        Route::post('auth/switch', [PartnerAuthController::class, 'switch']);

        Route::get('dashboard', [PartnerStudentController::class, 'dashboard']);
        Route::get('students', [PartnerStudentController::class, 'index']);
        Route::get('students/{id}', [PartnerStudentController::class, 'show']);
        Route::get('students/{id}/interviews/{session}', [PartnerStudentController::class, 'interview']);
        Route::get('students/{id}/interviews/{session}/answers/{answer}/recording', [PartnerStudentController::class, 'recording']);
        Route::post('students/{id}/notes', [PartnerStudentController::class, 'addNote'])->middleware('partner.role:consultancy_owner|consultancy_counsellor');
        Route::delete('notes/{note}', [PartnerStudentController::class, 'deleteNote'])->middleware('partner.role:consultancy_owner|consultancy_counsellor');

        Route::get('team', [PartnerTeamController::class, 'team']);
        Route::get('student-invite', [PartnerTeamController::class, 'studentInvite']);
        Route::middleware('partner.role:consultancy_owner')->group(function () {
            Route::patch('students/{id}/assignment', [PartnerStudentController::class, 'assign']);
            Route::post('team/invites', [PartnerTeamController::class, 'invite']);
            Route::delete('team/invites/{invite}', [PartnerTeamController::class, 'revokeInvite']);
            Route::patch('team/members/{member}', [PartnerTeamController::class, 'updateMember']);
            Route::delete('team/members/{member}', [PartnerTeamController::class, 'removeMember']);
            Route::post('student-invite/rotate', [PartnerTeamController::class, 'rotateCode']);
            Route::post('branding/logo', [PartnerTeamController::class, 'uploadLogo']);
            Route::delete('branding/logo', [PartnerTeamController::class, 'deleteLogo']);
        });
    });
});
