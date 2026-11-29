<?php

namespace App\Auth\Otp;

/** SMS/WhatsApp delivery (docs/spec/04 §3.4). Drivers: test (no SMS), and real providers once an account exists. */
interface OtpSender
{
    /** Whether this driver can deliver to the number at all. */
    public function canSendTo(string $e164): bool;

    /** Deliver the code. Must never log the code. Returns the provider's reference, if any. */
    public function send(string $e164, string $code, string $channel): ?string;

    public function name(): string;
}
