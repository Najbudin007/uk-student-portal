<?php

/** Consultancy portal (apps/partner), docs/spec/11 §8 and docs/spec/15 §6. */
return [
    // Where team invite links point (apps/partner) and where student invite links point (apps/web).
    'url' => rtrim((string) env('PARTNER_URL', 'http://localhost:3102'), '/'),
    'student_web_url' => rtrim((string) env('STUDENT_WEB_URL', 'http://localhost:3000'), '/'),
    'invite_ttl_days' => (int) env('PARTNER_INVITE_TTL_DAYS', 7),
    // D-11 branding: a small logo, stored on the default (private) disk and served through core-api.
    'logo_max_bytes' => 300 * 1024,
    'logo_disk' => env('PARTNER_LOGO_DISK', 'local'),
];
