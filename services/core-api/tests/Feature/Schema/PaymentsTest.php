<?php

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

function makeOrder(int $userId, int $total = 50_000): int
{
    return DB::table('orders')->insertGetId([
        'public_id' => (string) Str::ulid(), 'user_id' => $userId, 'currency' => 'NPR', 'subtotal_minor' => $total,
        'total_minor' => $total, 'idempotency_key' => Str::random(20), 'expires_at' => now()->addHour(),
    ]);
}

/** @param array<string, mixed> $overrides */
function makeAttempt(int $orderId, string $provider = 'khalti', array $overrides = []): int
{
    return DB::table('payment_attempts')->insertGetId($overrides + [
        'public_id' => (string) Str::ulid(), 'order_id' => $orderId, 'provider' => $provider, 'amount_minor' => 50_000, 'currency' => 'NPR',
    ]);
}

it('seeds the interview price at NPR 500 in paisa (M-2)', function () {
    $price = DB::table('prices')->join('products', 'products.id', '=', 'prices.product_id')
        ->where('products.code', 'interview_credit')->whereNull('prices.active_to')->first(['prices.currency', 'prices.amount_minor']);
    expect($price->currency)->toBe('NPR')->and((int) $price->amount_minor)->toBe(50_000);
});

it('never has two prices for the same product and currency at once', function () {
    $productId = DB::table('products')->where('code', 'interview_credit')->value('id');
    expectDbRejects(fn () => DB::table('prices')->insert([
        'product_id' => $productId, 'currency' => 'NPR', 'amount_minor' => 40_000, 'active_from' => now(),
    ]), 'prices_no_overlap');
});

it('keeps order totals consistent', function () {
    $u = makeStudent();
    expectDbRejects(fn () => DB::table('orders')->insert([
        'public_id' => (string) Str::ulid(), 'user_id' => $u, 'currency' => 'NPR', 'subtotal_minor' => 50_000,
        'discount_minor' => 0, 'total_minor' => 1, 'idempotency_key' => 'k', 'expires_at' => now(),
    ]), 'orders_total_is_subtotal_minus_discount');
});

it('rejects the same order request twice for one student', function () {
    $u = makeStudent();
    $row = ['user_id' => $u, 'currency' => 'NPR', 'subtotal_minor' => 50_000, 'total_minor' => 50_000, 'idempotency_key' => 'same', 'expires_at' => now()];
    DB::table('orders')->insert($row + ['public_id' => (string) Str::ulid()]);
    expectDbRejects(fn () => DB::table('orders')->insert($row + ['public_id' => (string) Str::ulid()]), 'orders_user_id_idempotency_key_key');
});

it('only marks an eSewa or Khalti attempt completed after server-side verification', function () {
    $order = makeOrder(makeStudent());
    expectDbRejects(fn () => makeAttempt($order, 'esewa', ['status' => 'completed', 'provider_ref' => 'T1']), 'completed_is_verified');
    $id = makeAttempt($order, 'esewa', ['status' => 'completed', 'provider_ref' => 'T1', 'verified_at' => now(), 'verification_payload' => '{"status":"COMPLETE"}']);
    expect($id)->toBeInt();
});

it('allows only one completed attempt per order', function () {
    $order = makeOrder(makeStudent());
    $done = ['status' => 'completed', 'verified_at' => now(), 'verification_payload' => '{}'];
    makeAttempt($order, 'khalti', $done + ['provider_ref' => 'pidx-1']);
    expectDbRejects(fn () => makeAttempt($order, 'esewa', $done + ['provider_ref' => 'esewa-1']), 'payment_attempts_one_completed_per_order');
});

it('never reuses a provider reference', function () {
    $u = makeStudent();
    makeAttempt(makeOrder($u), 'khalti', ['provider_ref' => 'pidx-dup']);
    expectDbRejects(fn () => makeAttempt(makeOrder($u), 'khalti', ['provider_ref' => 'pidx-dup']), 'payment_attempts_provider_provider_ref_key');
    // The same string at the other provider is a different payment.
    expect(makeAttempt(makeOrder($u), 'esewa', ['provider_ref' => 'pidx-dup']))->toBeInt();
});

it('processes a replayed callback once', function () {
    $row = ['provider' => 'khalti', 'kind' => 'redirect', 'dedupe_key' => 'pidx-1:Completed', 'payload' => '{}'];
    DB::table('payment_webhook_events')->insert($row);
    expectDbRejects(fn () => DB::table('payment_webhook_events')->insert($row), 'payment_webhook_events_provider_dedupe_key_key');
});
