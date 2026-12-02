<?php

use App\Billing\Esewa;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

const ESEWA_TEST_SECRET = '8gBm/:&EnhH.1/q';   // eSewa's published UAT secret (developer.esewa.com.np/pages/Test-credentials)

beforeEach(function () {
    config(['services.esewa.secret_key' => ESEWA_TEST_SECRET, 'services.esewa.product_code' => 'EPAYTEST',
        'services.esewa.status_url' => 'https://rc.esewa.test/api/epay/transaction/status/']);
    $this->student = makeStudent();
    $this->token = tokenFor($this->student);
});

function order(string $key = 'order-key-0001', array $body = ['product' => 'interview_credit'])
{
    app('auth')->forgetGuards();

    return test()->withToken(test()->token)->withHeader('Idempotency-Key', $key)->postJson('/api/v1/orders', $body);
}

function redirectData(array $fields): string
{
    $fields['signed_field_names'] = 'transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names';
    $msg = collect(explode(',', $fields['signed_field_names']))->map(fn ($k) => $k.'='.$fields[$k])->implode(',');
    $fields['signature'] = base64_encode(hash_hmac('sha256', $msg, ESEWA_TEST_SECRET, true));

    return base64_encode(json_encode($fields));
}

it('prices the order on the server and signs the eSewa form like the documented example', function () {
    $o = order('order-key-0001', ['product' => 'interview_credit', 'quantity' => 2])->assertCreated()->json('data');
    expect($o['order']['total_minor'])->toBe(100_000)->and($o['payment']['fields']['total_amount'])->toBe('1000')
        ->and($o['payment']['fields']['signed_field_names'])->toBe('total_amount,transaction_uuid,product_code')
        ->and($o['payment']['action'])->toContain('rc-epay.esewa.com.np');
    // HMAC-SHA256, base64, of the documented message format. The example outputs printed in eSewa's docs do not match
    // their own algorithm; this one was confirmed against the UAT form on 2026-12-02 (accepted with 302 to login;
    // a tampered signature got 400 ES104 "Invalid payload signature").
    expect(app(Esewa::class)->sign('total_amount=100,transaction_uuid=11-201-13,product_code=EPAYTEST'))->toBe('5DZywcrTKD0gia/rsSMcrRHmJl+4Tbol6S+lWgdJ94E=');
    // Same Idempotency-Key, same order.
    expect(order('order-key-0001', ['product' => 'interview_credit', 'quantity' => 2])->json('data.order.id'))->toBe($o['order']['id']);
});

it('grants credits only after the status API confirms, exactly once even if the redirect is replayed', function () {
    $o = order()->json('data');
    $uuid = $o['payment']['fields']['transaction_uuid'];
    Http::fake(['rc.esewa.test/*' => Http::response(['product_code' => 'EPAYTEST', 'transaction_uuid' => $uuid, 'total_amount' => 500.0, 'status' => 'COMPLETE', 'ref_id' => '0007G36'])]);
    $data = redirectData(['transaction_code' => '0007G36', 'status' => 'COMPLETE', 'total_amount' => '500.0', 'transaction_uuid' => $uuid, 'product_code' => 'EPAYTEST']);

    foreach ([1, 2] as $_) {
        app('auth')->forgetGuards();
        $this->withToken($this->token)->postJson('/api/v1/payments/esewa/return', ['data' => $data])->assertOk()->assertJsonPath('data.order.status', 'paid');
    }
    expect(balance($this->student))->toBe(1)
        ->and(DB::table('credit_ledger')->where(['user_id' => $this->student, 'reason' => 'purchase'])->count())->toBe(1)
        ->and(DB::table('payment_attempts')->where('public_id', $uuid)->value('provider_ref'))->toBe('0007G36');
});

it('never trusts a forged redirect: no credits unless eSewa itself says COMPLETE', function () {
    $o = order()->json('data');
    $uuid = $o['payment']['fields']['transaction_uuid'];
    Http::fake(['rc.esewa.test/*' => Http::response(['product_code' => 'EPAYTEST', 'transaction_uuid' => $uuid, 'total_amount' => 500.0, 'status' => 'NOT_FOUND', 'ref_id' => null])]);
    $forged = base64_encode(json_encode(['transaction_code' => 'X', 'status' => 'COMPLETE', 'total_amount' => '500.0', 'transaction_uuid' => $uuid,
        'product_code' => 'EPAYTEST', 'signed_field_names' => 'status', 'signature' => 'forged']));
    app('auth')->forgetGuards();
    $this->withToken($this->token)->postJson('/api/v1/payments/esewa/return', ['data' => $forged])->assertOk()->assertJsonPath('data.order.status', 'pending');
    expect(balance($this->student))->toBe(0)
        ->and(DB::table('payment_webhook_events')->where(['payment_attempt_id' => DB::table('payment_attempts')->where('public_id', $uuid)->value('id'), 'kind' => 'redirect'])->value('signature_valid'))->toBeFalse();
});

it('does not grant credits when eSewa confirms a different amount', function () {
    $o = order()->json('data');
    $uuid = $o['payment']['fields']['transaction_uuid'];
    Http::fake(['rc.esewa.test/*' => Http::response(['product_code' => 'EPAYTEST', 'transaction_uuid' => $uuid, 'total_amount' => 10.0, 'status' => 'COMPLETE', 'ref_id' => 'R1'])]);
    app('auth')->forgetGuards();
    $this->withToken($this->token)->postJson("/api/v1/orders/{$o['order']['id']}/check")->assertOk()->assertJsonPath('data.order.status', 'pending');
    expect(balance($this->student))->toBe(0)->and(DB::table('payment_attempts')->where('public_id', $uuid)->value('status'))->toBe('failed');
});

it('reconciles a payment whose redirect never arrived', function () {
    $o = order()->json('data');
    $uuid = $o['payment']['fields']['transaction_uuid'];
    $this->travel(6)->minutes();
    Http::fake(['rc.esewa.test/*' => Http::response(['product_code' => 'EPAYTEST', 'transaction_uuid' => $uuid, 'total_amount' => 500, 'status' => 'COMPLETE', 'ref_id' => 'R2'])]);
    $this->artisan('payments:reconcile')->assertSuccessful();
    expect(balance($this->student))->toBe(1);
});

it("hides another student's order", function () {
    $o = order()->json('data');
    $other = makeStudent('+9779800000002');
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($other))->getJson("/api/v1/orders/{$o['order']['id']}")->assertNotFound();
});
