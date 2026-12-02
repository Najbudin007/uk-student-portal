<?php

namespace App\Billing;

use App\Exceptions\ApiException;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

/**
 * Orders and eSewa payments (docs/spec/12 §10, 11 §6). The server computes every price; the browser only says which
 * product and how many. A payment is "completed" only after server-to-server verification, and credits are granted
 * in the same transaction, exactly once per order item (idempotency keys + unique indexes).
 */
class Payments
{
    public const ORDER_TTL_MINUTES = 30;

    public const CREDIT_VALIDITY_MONTHS = 12;   // M-11

    public function __construct(private Esewa $esewa) {}

    /** @return array<string, mixed> order + checkout form */
    public function createOrder(int $userId, string $productCode, int $quantity, string $idempotencyKey): array
    {
        if ($quantity < 1 || $quantity > 5) {
            throw new ApiException(422, 'validation_failed', 'You can buy between 1 and 5 credits at a time.');
        }
        if ($existing = DB::table('orders')->where(['user_id' => $userId, 'idempotency_key' => $idempotencyKey])->first()) {
            return $this->checkout($existing);
        }
        $product = DB::table('products')->where(['code' => $productCode, 'is_active' => true])->first()
            ?? throw new ApiException(404, 'not_found', 'That product is not available.');
        if ($product->credit_type === 'demo') {
            throw new ApiException(422, 'validation_failed', 'That product cannot be bought.');
        }
        $price = DB::table('prices')->where(['product_id' => $product->id, 'currency' => 'NPR'])->where('active_from', '<=', now())
            ->where(fn ($q) => $q->whereNull('active_to')->orWhere('active_to', '>', now()))->first()
            ?? throw new ApiException(503, 'price_unavailable', 'This product has no current price. Please try again later.');

        $order = DB::transaction(function () use ($userId, $product, $price, $quantity, $idempotencyKey) {
            $line = (int) $price->amount_minor * $quantity;
            $orderId = DB::table('orders')->insertGetId([
                'public_id' => (string) Str::ulid(), 'user_id' => $userId, 'status' => 'pending', 'currency' => 'NPR',
                'subtotal_minor' => $line, 'discount_minor' => 0, 'total_minor' => $line, 'idempotency_key' => $idempotencyKey,
                // Revenue attribution: the student's consultancy at the time of purchase (docs/spec/15).
                'consultancy_id' => DB::table('student_consultancy_links')->where(['student_id' => $userId, 'status' => 'active'])->value('consultancy_id'),
                'expires_at' => now()->addMinutes(self::ORDER_TTL_MINUTES),
            ]);
            DB::table('order_items')->insert(['order_id' => $orderId, 'product_id' => $product->id, 'price_id' => $price->id, 'quantity' => $quantity,
                'unit_amount_minor' => $price->amount_minor, 'line_total_minor' => $line, 'credits_per_unit' => $product->credits_granted]);

            return DB::table('orders')->find($orderId);
        });

        return $this->checkout($order);
    }

    /** The eSewa form for the order's open attempt (a new attempt if the last one ended). */
    public function checkout(object $order): array
    {
        if ($order->status !== 'pending' || now()->gt($order->expires_at)) {
            return ['order' => $this->present($order), 'payment' => null];
        }
        $attempt = DB::table('payment_attempts')->where(['order_id' => $order->id, 'provider' => 'esewa'])->whereIn('status', ['initiated', 'pending'])
            ->where('expires_at', '>', now())->orderByDesc('id')->first();
        if (! $attempt) {
            $id = DB::table('payment_attempts')->insertGetId([
                'public_id' => (string) Str::ulid(), 'order_id' => $order->id, 'provider' => 'esewa', 'amount_minor' => $order->total_minor,
                'currency' => $order->currency, 'status' => 'initiated', 'expires_at' => now()->addMinutes(15),
            ]);
            $attempt = DB::table('payment_attempts')->find($id);
        }
        $form = $this->esewa->checkoutForm($attempt->public_id, (int) $attempt->amount_minor);
        DB::table('payment_attempts')->where('id', $attempt->id)->update(['raw_request' => json_encode(collect($form['fields'])->except('signature')->all())]);

        return ['order' => $this->present($order), 'payment' => ['provider' => 'esewa', 'attempt_id' => $attempt->public_id] + $form];
    }

    /**
     * The student came back from eSewa with ?data=…. Record the payload (deduplicated), check its signature, then
     * confirm with the status API. Only a verified COMPLETE grants credits.
     */
    public function confirmRedirect(int $userId, string $data): array
    {
        ['payload' => $payload, 'signature_valid' => $valid] = $this->esewa->decodeRedirect($data);
        $uuid = (string) ($payload['transaction_uuid'] ?? '');
        $attempt = DB::table('payment_attempts as pa')->join('orders as o', 'o.id', '=', 'pa.order_id')
            ->where(['pa.public_id' => $uuid, 'o.user_id' => $userId, 'pa.provider' => 'esewa'])->select('pa.*')->first()
            ?? throw new ApiException(404, 'not_found', 'We could not find that payment.');

        $dedupe = 'redirect:'.$uuid.':'.($payload['transaction_code'] ?? '').':'.($payload['status'] ?? '');
        DB::table('payment_webhook_events')->insertOrIgnore([
            'provider' => 'esewa', 'kind' => 'redirect', 'dedupe_key' => Str::limit($dedupe, 190, ''), 'payment_attempt_id' => $attempt->id,
            'payload' => json_encode($payload), 'signature_valid' => $valid,
        ]);
        if (! $valid) {
            Log::warning('payments.esewa.bad_signature', ['attempt' => $attempt->public_id]);
        }
        DB::table('payment_attempts')->where('id', $attempt->id)->whereNull('raw_response')->update(['raw_response' => json_encode($payload)]);

        // Whatever the redirect says, the status API decides.
        return $this->verify($attempt);
    }

    /** Ask eSewa for the truth about one attempt and apply it. Safe to call repeatedly. */
    public function verify(object $attempt): array
    {
        $attempt = DB::table('payment_attempts')->find($attempt->id);
        $order = DB::table('orders')->find($attempt->order_id);
        if ($attempt->status === 'completed') {
            return $this->result($order);
        }
        try {
            $status = $this->esewa->status($attempt->public_id, (int) $attempt->amount_minor);
        } catch (Throwable $e) {
            Log::warning('payments.esewa.status_unavailable', ['attempt' => $attempt->public_id, 'error' => $e->getMessage()]);

            return $this->result($order, 'We are still confirming your payment with eSewa. This usually takes a minute.');
        }
        DB::table('payment_webhook_events')->insertOrIgnore([
            'provider' => 'esewa', 'kind' => 'status_lookup', 'dedupe_key' => Str::limit('status:'.$attempt->public_id.':'.($status['status'] ?? '').':'.($status['ref_id'] ?? '').':'.now()->format('YmdHi'), 190, ''),
            'payment_attempt_id' => $attempt->id, 'payload' => json_encode($status), 'signature_valid' => null, 'processed_at' => now(),
        ]);
        $state = strtoupper((string) ($status['status'] ?? ''));
        $amountOk = isset($status['total_amount']) && Esewa::toMinor($status['total_amount']) === (int) $attempt->amount_minor
            && ($status['transaction_uuid'] ?? null) === $attempt->public_id
            && ($status['product_code'] ?? null) === config('services.esewa.product_code');

        if ($state === 'COMPLETE' && $amountOk && ! empty($status['ref_id'])) {
            $this->complete($attempt, $order, $status);
        } elseif ($state === 'COMPLETE') {
            // Paid but not for what we asked: never grant (possible tampering). Finance investigates.
            DB::table('payment_attempts')->where('id', $attempt->id)->update(['status' => 'failed', 'failure_reason' => 'Amount or merchant mismatch on verification',
                'verification_payload' => json_encode($status)]);
            Log::error('payments.esewa.mismatch', ['attempt' => $attempt->public_id]);
        } elseif ($state === 'PENDING' || $state === 'AMBIGUOUS') {
            DB::table('payment_attempts')->where('id', $attempt->id)->whereIn('status', ['initiated', 'pending'])->update(['status' => 'pending']);
        } elseif (in_array($state, ['NOT_FOUND', 'CANCELED', 'FULL_REFUND', 'PARTIAL_REFUND'], true)) {
            $final = $state === 'NOT_FOUND' && now()->lt($attempt->expires_at) ? null : 'failed';
            if ($final) {
                DB::table('payment_attempts')->where('id', $attempt->id)->whereIn('status', ['initiated', 'pending'])
                    ->update(['status' => 'failed', 'failure_reason' => 'eSewa status '.$state, 'verification_payload' => json_encode($status)]);
            }
        }

        return $this->result(DB::table('orders')->find($order->id));
    }

    /** Complete the attempt, mark the order paid and grant credits, all in one transaction. */
    private function complete(object $attempt, object $order, array $status): void
    {
        DB::transaction(function () use ($attempt, $order, $status) {
            $locked = DB::table('orders')->where('id', $order->id)->lockForUpdate()->first();
            if ($locked->status === 'paid') {
                return;
            }
            DB::table('payment_attempts')->where('id', $attempt->id)->update([
                'status' => 'completed', 'provider_ref' => (string) $status['ref_id'], 'verified_at' => now(), 'verification_payload' => json_encode($status),
            ]);
            DB::table('orders')->where('id', $order->id)->update(['status' => 'paid', 'paid_at' => now()]);
            $items = DB::table('order_items as i')->join('products as p', 'p.id', '=', 'i.product_id')->where('i.order_id', $order->id)->get(['i.*', 'p.credit_type']);
            foreach ($items as $item) {
                $credits = (int) $item->quantity * (int) $item->credits_per_unit;
                DB::table('credit_ledger')->insertOrIgnore([
                    'public_id' => (string) Str::ulid(), 'user_id' => $order->user_id, 'credit_type' => $item->credit_type, 'delta' => $credits,
                    'reason' => 'purchase', 'order_item_id' => $item->id, 'expires_at' => now()->addMonths(self::CREDIT_VALIDITY_MONTHS),
                    'idempotency_key' => "order:{$order->id}:item:{$item->id}",
                ]);
            }
            Audit::log('payment.completed', $order->user_id, 'student', 'order', $order->id, null, null, ['provider' => 'esewa', 'ref' => $status['ref_id']]);
        });
    }

    /** Reconcile attempts with no final answer after 5 minutes (12 §10.2, eSewa: use the status API after 5 minutes). */
    public function reconcile(): int
    {
        $n = 0;
        foreach (DB::table('payment_attempts')->where('provider', 'esewa')->whereIn('status', ['initiated', 'pending'])
            ->where('created_at', '<', now()->subMinutes(5))->where('created_at', '>', now()->subDays(3))->limit(200)->get() as $attempt) {
            $this->verify($attempt);
            $n++;
        }
        DB::table('orders')->where('status', 'pending')->where('expires_at', '<', now()->subHour())
            ->whereNotExists(fn ($q) => $q->from('payment_attempts')->whereColumn('order_id', 'orders.id')->whereIn('status', ['initiated', 'pending', 'completed']))
            ->update(['status' => 'expired']);

        return $n;
    }

    public function present(object $order): array
    {
        return ['id' => $order->public_id, 'status' => $order->status, 'currency' => $order->currency, 'total_minor' => (int) $order->total_minor,
            'created_at' => $order->created_at, 'paid_at' => $order->paid_at, 'expires_at' => $order->expires_at];
    }

    private function result(object $order, ?string $message = null): array
    {
        $attempt = DB::table('payment_attempts')->where('order_id', $order->id)->orderByDesc('id')->first();

        return ['order' => $this->present($order), 'payment_status' => $attempt?->status,
            'message' => $message ?? match (true) {
                $order->status === 'paid' => 'Payment confirmed. Your interview credit is ready.',
                $attempt?->status === 'pending' => 'eSewa has not confirmed the payment yet. We will keep checking.',
                default => 'The payment was not completed. You have not been charged by us.',
            }];
    }
}
