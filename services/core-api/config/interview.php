<?php

return [
    /*
    | Recording retention (M-4, decided 2026-11-30): 90 days by default, configurable per environment. Students are told
    | the period before recording and can delete earlier; transcripts, scores and feedback are kept separately.
    */
    'recording_retention_days' => (int) env('RECORDING_RETENTION_DAYS', 90),

    /*
    | Where recordings live (rule 16: private, signed URLs only).
    | - "s3": a private S3/MinIO bucket. The browser PUTs straight to a presigned URL.
    | - "local": private disk on this server, for development without object storage. Uploads and playback go through
    |   short-lived signed routes on core-api; the files are never in a public directory.
    */
    'recordings_disk' => env('RECORDINGS_DISK', 'local'),
    'recordings_prefix' => 'recordings',
    // How the AI service reaches core-api for local-disk recordings (signed, ≤ 5 min).
    'internal_base_url' => env('CORE_INTERNAL_URL', env('APP_URL', 'http://127.0.0.1:8080')),
    'upload_url_ttl_seconds' => 600,      // 12 §7.3: presigned PUT valid 10 minutes
    'playback_url_ttl_seconds' => 300,    // rule 16: signed playback URL valid at most 5 minutes
    'max_recording_bytes' => 62_914_560,  // 60 MB
    'allowed_mime' => ['video/webm', 'video/mp4', 'audio/webm', 'audio/mp4'],
    'answer_grace_seconds' => 3,          // 12 §7.2: answers past the limit + 3 s are cut at the limit

    // Questions asked in the student's last N sessions of the same category are not repeated (12 §6.2 rule 3).
    'no_repeat_sessions' => 3,
    // Topics scored below this last time get one extra question (12 §6.2 rule 4).
    'weak_topic_threshold' => 60,

    /*
    | Evaluation pipeline (12 §8.4). Runs as a queued job; each stage is idempotent so retries resume where they stopped.
    */
    'pipeline' => [
        'tries' => (int) env('EVALUATION_TRIES', 3),
        'backoff_seconds' => [30, 120],
        'http_timeout_seconds' => (int) env('AI_SERVICE_TIMEOUT', 280),
    ],

    // University interview patterns (docs/spec/15): the person who submits a version can't approve it.
    'patterns' => ['require_second_reviewer' => (bool) env('PATTERNS_REQUIRE_SECOND_REVIEWER', true)],

    // Students may ask for a review of their report (12 §11), which also consents to staff viewing that session's recordings.
    'flag_reason_max' => 1000,
];
