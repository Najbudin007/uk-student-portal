<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'token' => env('POSTMARK_TOKEN'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'resend' => [
        'key' => env('RESEND_KEY'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    // AI service (services/ai). Called only by queued jobs and the live-interview turn, with a shared internal token.
    'ai' => [
        'url' => rtrim((string) env('AI_SERVICE_URL', 'http://127.0.0.1:8000'), '/'),
        'token' => env('AI_SERVICE_TOKEN'),
    ],

    /*
    | eSewa ePay v2 (docs/spec/12 §10, decision 2026-12-02: eSewa only, test credentials first).
    | UAT values are eSewa's published test merchant (developer.esewa.com.np/pages/Test-credentials); production values
    | come from the secret manager. The redirect is never trusted: every payment is confirmed with the status API.
    */
    'esewa' => [
        'product_code' => env('ESEWA_PRODUCT_CODE', 'EPAYTEST'),
        'secret_key' => env('ESEWA_SECRET_KEY'),
        'form_url' => env('ESEWA_FORM_URL', 'https://rc-epay.esewa.com.np/api/epay/main/v2/form'),
        'status_url' => env('ESEWA_STATUS_URL', 'https://rc.esewa.com.np/api/epay/transaction/status/'),
        // Where eSewa sends the student back: the web app, which relays the signed result to core-api.
        'success_url' => env('ESEWA_SUCCESS_URL', 'http://localhost:3000/payments/esewa/return'),
        'failure_url' => env('ESEWA_FAILURE_URL', 'http://localhost:3000/payments/esewa/failed'),
    ],

    // "Sign in with Google" (docs/spec/03 §5). The client ID is public; ID tokens must be issued for it (aud).
    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'jwks_url' => 'https://www.googleapis.com/oauth2/v3/certs',
        'issuers' => ['accounts.google.com', 'https://accounts.google.com'],
    ],

];
