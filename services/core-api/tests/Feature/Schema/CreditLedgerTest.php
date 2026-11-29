<?php

use Illuminate\Support\Facades\DB;

it('grants the free demo only once per student account (M-2)', function () {
    $u = makeStudent();
    ledger($u, 1, 'free_demo', ['idempotency_key' => "free_demo:user:{$u}"]);
    expect(balance($u, 'demo'))->toBe(1);

    expectDbRejects(fn () => ledger($u, 1, 'free_demo'), 'credit_ledger_one_free_demo');
    expectDbRejects(fn () => ledger($u, 2, 'free_demo'), 'free_demo_is_one_credit');
    expectDbRejects(fn () => ledger($u, 1, 'free_demo', ['credit_type' => 'interview']), 'free_demo_is_one_credit');
    expect(balance($u, 'demo'))->toBe(1);
});

it('remembers free demo claims by phone hash across deleted accounts', function () {
    $u = makeStudent();
    DB::table('free_demo_claims')->insert(['claim_hash' => str_repeat('a', 64), 'user_id' => $u]);
    $u2 = makeStudent('+9779800000002');
    expectDbRejects(fn () => DB::table('free_demo_claims')->insert(['claim_hash' => str_repeat('a', 64), 'user_id' => $u2]), 'free_demo_claims_pkey');
});

it('lets the free demo pay for a 4-question demo of either type, and nothing else (M-3)', function () {
    $u = makeStudent();
    $demo = ledger($u, 1, 'free_demo');
    $full = makeSession($u);
    expectDbRejects(fn () => ledger($u, -1, 'session_start', ['credit_type' => 'demo', 'lot_id' => $demo, 'session_id' => $full]), 'cannot pay for a full session');
    endSession($full);

    $ukviDemo = makeSession($u, template: 'demo-ukvi');
    ledger($u, -1, 'session_start', ['credit_type' => 'demo', 'lot_id' => $demo, 'session_id' => $ukviDemo]);
    expect(balance($u, 'demo'))->toBe(0);
    endSession($ukviDemo);

    // Once used, no second demo: no demo lot is left, and none can be granted.
    $again = makeSession($u, template: 'demo-pre-cas');
    expectDbRejects(fn () => ledger($u, -1, 'session_start', ['credit_type' => 'demo', 'lot_id' => $demo, 'session_id' => $again]), 'has 0 left');
    expectDbRejects(fn () => ledger($u, 1, 'free_demo'), 'credit_ledger_one_free_demo');
});

it('never pays for a demo with a paid interview credit, and never sells demo credits', function () {
    $u = makeStudent();
    $paid = ledger($u, 1, 'admin_adjustment', ['adjusted_by' => makeStaff(), 'note' => 'test']);
    $demoSession = makeSession($u, template: 'demo-pre-cas');
    expectDbRejects(fn () => ledger($u, -1, 'session_start', ['lot_id' => $paid, 'session_id' => $demoSession]), 'cannot pay for a demo session');
    expectDbRejects(fn () => ledger($u, 1, 'purchase', ['credit_type' => 'demo', 'order_item_id' => 1]), 'demo_credits_are_never_sold');
});

it('is append-only', function () {
    $u = makeStudent();
    $id = ledger($u, 1, 'free_demo');
    expectDbRejects(fn () => DB::table('credit_ledger')->where('id', $id)->update(['delta' => 5]), 'append-only');
    expectDbRejects(fn () => DB::table('credit_ledger')->where('id', $id)->delete(), 'append-only');
});

it('keeps the balance in step and never lets it go negative', function () {
    $u = makeStudent();
    $lot = ledger($u, 1, 'admin_adjustment', ['adjusted_by' => makeStaff(), 'note' => 'test']);
    $s1 = makeSession($u);
    ledger($u, -1, 'session_start', ['lot_id' => $lot, 'session_id' => $s1]);
    expect(balance($u))->toBe(0);

    endSession($s1);
    $s2 = makeSession($u);
    expectDbRejects(fn () => ledger($u, -1, 'session_start', ['lot_id' => $lot, 'session_id' => $s2]), 'has 0 left');
    expect(balance($u))->toBe(0);
});

it('rejects a draw without a lot, from another student, or from an expired lot', function () {
    $a = makeStudent();
    $b = makeStudent('+9779800000002');
    $staff = makeStaff();
    $lotA = ledger($a, 1, 'admin_adjustment', ['adjusted_by' => $staff, 'note' => 'a']);
    $expired = ledger($b, 1, 'admin_adjustment', ['adjusted_by' => $staff, 'note' => 'goodwill', 'expires_at' => now()->subDay()]);
    $s = makeSession($b);

    expectDbRejects(fn () => ledger($b, -1, 'session_start', ['session_id' => $s]), 'grants_are_lots');
    expectDbRejects(fn () => ledger($b, -1, 'session_start', ['session_id' => $s, 'lot_id' => $lotA]), 'Invalid credit lot');
    expectDbRejects(fn () => ledger($b, -1, 'session_start', ['session_id' => $s, 'lot_id' => $expired]), 'has expired');

    // The expiry job can still close out an expired lot.
    ledger($b, -1, 'expiry', ['lot_id' => $expired]);
    expect(balance($b))->toBe(0);
});

it('consumes at most one credit per session and refunds at most once', function () {
    $u = makeStudent();
    $staff = makeStaff();
    $lot = ledger($u, 1, 'admin_adjustment', ['adjusted_by' => $staff, 'note' => 'one']);
    $lot2 = ledger($u, 1, 'admin_adjustment', ['adjusted_by' => $staff, 'note' => 'two']);
    $s = makeSession($u);
    ledger($u, -1, 'session_start', ['lot_id' => $lot, 'session_id' => $s]);
    expectDbRejects(fn () => ledger($u, -1, 'session_start', ['lot_id' => $lot2, 'session_id' => $s]), 'credit_ledger_one_start_per_session');

    ledger($u, 1, 'session_refund', ['session_id' => $s]);
    expectDbRejects(fn () => ledger($u, 1, 'session_refund', ['session_id' => $s]), 'credit_ledger_one_refund_per_session');
    expect(balance($u))->toBe(2);
});

it('requires an actor and a note for staff adjustments', function () {
    $u = makeStudent();
    expectDbRejects(fn () => ledger($u, 1, 'admin_adjustment'), 'adjustment_has_actor_and_note');
});

it('ties purchases to an order item', function () {
    $u = makeStudent();
    expectDbRejects(fn () => ledger($u, 1, 'purchase'), 'purchase_has_item');
});

it('rejects a replayed grant with the same idempotency key', function () {
    $u = makeStudent();
    ledger($u, 1, 'free_demo', ['idempotency_key' => 'order:1:item:1']);
    expectDbRejects(fn () => ledger($u, 1, 'admin_adjustment', ['idempotency_key' => 'order:1:item:1', 'adjusted_by' => makeStaff(), 'note' => 'x']), 'idempotency_key');
});
