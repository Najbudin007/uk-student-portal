<?php

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

function staffCall(string $token, string $method, string $uri, array $data = [])
{
    app('auth')->forgetGuards();

    return test()->withToken($token)->json($method, "/api/v1/admin/{$uri}", $data);
}

function studentCall(int $student, string $method, string $uri, array $data = [])
{
    app('auth')->forgetGuards();

    return test()->withToken(tokenFor($student))->json($method, "/api/v1/{$uri}", $data);
}

beforeEach(function () {
    [, $this->super] = staffWithToken(['super_admin'], 'super@example.test');
    $this->tenant = staffCall($this->super, 'POST', 'tenants', ['name' => 'Himalayan Pathways', 'city' => 'Kathmandu', 'contact_email' => 'owner@hp.test'])
        ->assertCreated()->json('data');
});

it('lets only super admins manage tenants, and keeps a status history', function () {
    [, $content] = staffWithToken(['content_manager'], 'content@example.test');
    staffCall($content, 'GET', 'tenants')->assertForbidden();
    staffCall($content, 'GET', 'revenue')->assertForbidden();

    expect($this->tenant['status'])->toBe('under_review')->and($this->tenant['invite_code'])->toMatch('/^[A-Z0-9]{8}$/');
    staffCall($this->super, 'POST', "tenants/{$this->tenant['id']}/status", ['status' => 'approved'])->assertStatus(422);   // reason required
    $t = staffCall($this->super, 'POST', "tenants/{$this->tenant['id']}/status", ['status' => 'approved', 'reason' => 'Documents checked'])->assertOk()->json('data');
    expect($t['status'])->toBe('approved')->and($t['history'])->toHaveCount(2)
        ->and(DB::table('audit_logs')->where('action', 'consultancy.approved')->exists())->toBeTrue();
    expect(fn () => DB::table('consultancy_status_events')->delete())->toThrow(QueryException::class);   // append-only
});

it('links a student only to an approved consultancy, with consent, one at a time (D-1)', function () {
    $student = makeStudent();
    studentCall($student, 'POST', 'me/consultancy', ['code' => $this->tenant['invite_code'], 'consent' => true])->assertNotFound();   // not approved yet

    staffCall($this->super, 'POST', "tenants/{$this->tenant['id']}/status", ['status' => 'approved', 'reason' => 'Documents checked'])->assertOk();
    studentCall($student, 'GET', "consultancies/lookup?code={$this->tenant['invite_code']}")->assertOk()->assertJsonPath('data.name', 'Himalayan Pathways');
    studentCall($student, 'POST', 'me/consultancy', ['code' => $this->tenant['invite_code']])->assertStatus(422);   // consent required
    studentCall($student, 'POST', 'me/consultancy', ['code' => strtolower($this->tenant['invite_code']), 'consent' => true])->assertCreated()
        ->assertJsonPath('data.name', 'Himalayan Pathways')->assertJsonPath('data.share_recordings', false);
    expect(DB::table('consents')->where(['user_id' => $student, 'type' => 'share_interview_data_with_consultancy', 'granted' => true])->exists())->toBeTrue();

    // Switching ends the first link; only one is ever active.
    $other = staffCall($this->super, 'POST', 'tenants', ['name' => 'Everest Education'])->json('data');
    staffCall($this->super, 'POST', "tenants/{$other['id']}/status", ['status' => 'approved', 'reason' => 'Documents checked']);
    studentCall($student, 'POST', 'me/consultancy', ['code' => $other['invite_code'], 'consent' => true])->assertCreated();
    expect(DB::table('student_consultancy_links')->where(['student_id' => $student, 'status' => 'active'])->count())->toBe(1);

    studentCall($student, 'DELETE', 'me/consultancy')->assertNoContent();
    expect(DB::table('student_consultancy_links')->where(['student_id' => $student, 'status' => 'active'])->count())->toBe(0)
        ->and(DB::table('consents')->where(['user_id' => $student, 'type' => 'share_interview_data_with_consultancy', 'granted' => false])->exists())->toBeTrue();
});

it("shows super admins every tenant's students and filters by tenant", function () {
    staffCall($this->super, 'POST', "tenants/{$this->tenant['id']}/status", ['status' => 'approved', 'reason' => 'Documents checked']);
    $linked = makeStudent('+9779800000001');
    $direct = makeStudent('+9779800000002');
    studentCall($linked, 'POST', 'me/consultancy', ['code' => $this->tenant['invite_code'], 'consent' => true]);

    $all = staffCall($this->super, 'GET', 'students')->assertOk()->json('data');
    expect(count($all))->toBe(2);
    expect(staffCall($this->super, 'GET', "students?consultancy={$this->tenant['id']}")->json('data'))->toHaveCount(1)
        ->and(staffCall($this->super, 'GET', 'students?consultancy=none')->json('data.0.consultancy'))->toBeNull();
    $detail = staffCall($this->super, 'GET', "tenants/{$this->tenant['id']}")->json('data');
    expect($detail['students'])->toHaveCount(1)->and($detail['students'][0]['status'])->toBe('active');
    void($direct);
});

it('reports revenue only from paid orders, attributed to the tenant at the time of purchase', function () {
    config(['services.esewa.secret_key' => '8gBm/:&EnhH.1/q', 'services.esewa.status_url' => 'https://rc.esewa.test/status']);
    staffCall($this->super, 'POST', "tenants/{$this->tenant['id']}/status", ['status' => 'approved', 'reason' => 'Documents checked']);
    $student = makeStudent();
    studentCall($student, 'POST', 'me/consultancy', ['code' => $this->tenant['invite_code'], 'consent' => true]);

    app('auth')->forgetGuards();
    $paid = $this->withToken(tokenFor($student))->withHeader('Idempotency-Key', 'order-revenue-0001')->postJson('/api/v1/orders', ['product' => 'interview_credit', 'quantity' => 2])->json('data');
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($student))->withHeader('Idempotency-Key', 'order-revenue-0002')->postJson('/api/v1/orders', ['product' => 'interview_credit']);   // never paid
    Http::fake(['rc.esewa.test/*' => Http::response(['product_code' => 'EPAYTEST', 'transaction_uuid' => $paid['payment']['fields']['transaction_uuid'],
        'total_amount' => 1000, 'status' => 'COMPLETE', 'ref_id' => 'REF1'])]);
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($student))->postJson("/api/v1/orders/{$paid['order']['id']}/check")->assertJsonPath('data.order.status', 'paid');

    // The student later leaves: the payment stays attributed to the tenant.
    studentCall($student, 'DELETE', 'me/consultancy');

    $r = staffCall($this->super, 'GET', 'revenue')->assertOk()->json('data');
    expect($r['totals'][0])->toMatchArray(['currency' => 'NPR', 'orders' => 1, 'gross_minor' => 100_000, 'paying_students' => 1])
        ->and($r['by_consultancy'][0])->toMatchArray(['consultancy' => 'Himalayan Pathways', 'gross_minor' => 100_000])
        ->and($r['credits']['sold'])->toBe(2);
    expect(staffCall($this->super, 'GET', "tenants/{$this->tenant['id']}")->json('data.revenue_all_time_minor'))->toBe(100_000);

    [, $finance] = staffWithToken(['finance_admin'], 'finance@example.test');
    staffCall($finance, 'GET', 'revenue')->assertOk();
    staffCall($finance, 'GET', 'tenants')->assertForbidden();
});

function void(mixed ...$_): void {}
