<?php

namespace App\Exceptions;

use RuntimeException;

/** A client-facing error with a stable code (docs/spec/01 §3 error envelope). */
class ApiException extends RuntimeException
{
    /**
     * @param  array<string, mixed>  $details
     * @param  array<string, string>  $headers
     */
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
        public readonly array $details = [],
        public readonly array $headers = [],
    ) {
        parent::__construct($message);
    }

    public static function rateLimited(int $retryAfter, string $message = 'Too many requests. Please wait and try again.'): self
    {
        return new self(429, 'rate_limited', $message, ['retry_after' => $retryAfter], ['Retry-After' => (string) $retryAfter]);
    }
}
