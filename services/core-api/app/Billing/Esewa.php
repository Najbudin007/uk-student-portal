<?php

namespace App\Billing;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * eSewa ePay v2 (developer.esewa.com.np/pages/Epay), read 2026-12-02:
 * - Request: POST form to the ePay form URL with amount fields, transaction_uuid, product_code, success/failure URLs,
 *   signed_field_names = "total_amount,transaction_uuid,product_code" and an HMAC-SHA256 (base64) signature of
 *   "total_amount=…,transaction_uuid=…,product_code=…" with the merchant secret.
 * - Success redirect: ?data=<base64 JSON> with transaction_code, status, total_amount, transaction_uuid, product_code,
 *   signed_field_names and signature (same HMAC over the listed fields).
 * - Status API: GET …/transaction/status/?product_code&total_amount&transaction_uuid → status COMPLETE | PENDING |
 *   FULL_REFUND | PARTIAL_REFUND | AMBIGUOUS | NOT_FOUND | CANCELED, with ref_id.
 * The redirect is never trusted on its own: credits are granted only after the status API says COMPLETE.
 */
class Esewa implements PaymentProvider
{
    public function name(): string
    {
        return 'esewa';
    }

    public function secret(): string
    {
        $secret = (string) config('services.esewa.secret_key');
        if ($secret === '') {
            throw new RuntimeException('ESEWA_SECRET_KEY is not configured.');
        }
        if (app()->isProduction() && config('services.esewa.product_code') === 'EPAYTEST') {
            throw new RuntimeException('eSewa test merchant credentials must not be used in production.');
        }

        return $secret;
    }

    /** NPR minor units (paisa) to the amount string eSewa expects: "500" or "500.50". */
    public static function amount(int $minor): string
    {
        return $minor % 100 === 0 ? (string) intdiv($minor, 100) : number_format($minor / 100, 2, '.', '');
    }

    /** eSewa echoes amounts like "1,000.0"; back to paisa. */
    public static function toMinor(string|int|float $amount): int
    {
        return (int) round(((float) str_replace(',', '', (string) $amount)) * 100);
    }

    public function sign(string $message): string
    {
        return base64_encode(hash_hmac('sha256', $message, $this->secret(), true));
    }

    /** @param array<string, mixed> $fields */
    public function signFields(array $fields, string $signedFieldNames): string
    {
        $parts = array_map(fn ($name) => $name.'='.($fields[$name] ?? ''), explode(',', $signedFieldNames));

        return $this->sign(implode(',', $parts));
    }

    /** @return array{action: string, method: string, fields: array<string, string>} */
    public function checkoutForm(string $transactionUuid, int $amountMinor): array
    {
        $total = self::amount($amountMinor);
        $fields = [
            'amount' => $total, 'tax_amount' => '0', 'product_service_charge' => '0', 'product_delivery_charge' => '0',
            'total_amount' => $total, 'transaction_uuid' => $transactionUuid, 'product_code' => (string) config('services.esewa.product_code'),
            'success_url' => (string) config('services.esewa.success_url'), 'failure_url' => (string) config('services.esewa.failure_url'),
            'signed_field_names' => 'total_amount,transaction_uuid,product_code',
        ];
        $fields['signature'] = $this->signFields($fields, $fields['signed_field_names']);

        return ['action' => (string) config('services.esewa.form_url'), 'method' => 'POST', 'fields' => $fields];
    }

    /**
     * Decode and check the success redirect payload. Returns the payload and whether its signature is valid.
     *
     * @return array{payload: array<string, mixed>, signature_valid: bool}
     */
    public function decodeRedirect(string $data): array
    {
        $json = json_decode((string) base64_decode(strtr($data, '-_', '+/'), true), true);
        if (! is_array($json) || ! isset($json['transaction_uuid'], $json['signed_field_names'], $json['signature'])) {
            return ['payload' => is_array($json) ? $json : [], 'signature_valid' => false];
        }
        $expected = $this->signFields($json, (string) $json['signed_field_names']);

        return ['payload' => $json, 'signature_valid' => hash_equals($expected, (string) $json['signature'])];
    }

    /** Server-to-server status lookup. @return array<string, mixed> */
    public function status(string $transactionUuid, int $amountMinor): array
    {
        return Http::timeout(15)->acceptJson()->get((string) config('services.esewa.status_url'), [
            'product_code' => config('services.esewa.product_code'),
            'total_amount' => self::amount($amountMinor),
            'transaction_uuid' => $transactionUuid,
        ])->throw()->json() ?? [];
    }
}
