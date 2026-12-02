<?php

namespace App\Billing;

/** A payment gateway (docs/spec/12 §10.2): orders and the ledger never depend on which one is used. */
interface PaymentProvider
{
    public function name(): string;

    /** @return array{action: string, method: string, fields: array<string, string>} */
    public function checkoutForm(string $transactionUuid, int $amountMinor): array;

    /** @return array<string, mixed> */
    public function status(string $transactionUuid, int $amountMinor): array;
}
