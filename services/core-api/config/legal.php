<?php

// Versions recorded with every consent (docs/spec/12 §5.1). Bump when the text changes.
return [
    'terms_version' => env('TERMS_VERSION', '2026-11'),
    'privacy_version' => env('PRIVACY_VERSION', '2026-11'),
    'ai_processing_version' => env('AI_PROCESSING_VERSION', '2026-11'),
    // Consent asked at the start of every interview (12 §7.1): what is recorded, where, who sees it, how long it is kept.
    'recording_version' => env('RECORDING_CONSENT_VERSION', '2026-12'),
    'session_review_version' => env('SESSION_REVIEW_CONSENT_VERSION', '2026-12'),
];
