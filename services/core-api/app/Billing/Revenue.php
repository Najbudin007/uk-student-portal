<?php

namespace App\Billing;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Revenue reporting for platform staff (docs/spec/15 §2). Built only from orders that are PAID, i.e. confirmed with
 * eSewa server-to-server (12 §10.2); money is integer minor units (rule 11). Each order is attributed to the tenant the
 * student belonged to when they paid (orders.consultancy_id), never re-attributed later.
 */
class Revenue
{
    /** @return array<string, mixed> */
    public function summary(CarbonImmutable $from, CarbonImmutable $to, ?int $consultancyId = null): array
    {
        $paid = fn () => DB::table('orders as o')->where('o.status', 'paid')->whereBetween('o.paid_at', [$from, $to])
            ->when($consultancyId, fn ($q, $c) => $q->where('o.consultancy_id', $c));

        $totals = $paid()->selectRaw('o.currency, count(*) AS orders, sum(o.total_minor) AS gross_minor, count(DISTINCT o.user_id) AS paying_students')
            ->groupBy('o.currency')->get();
        $refunds = DB::table('refunds as r')->join('orders as o', 'o.id', '=', 'r.order_id')->where('r.status', 'completed')
            ->whereBetween('r.completed_at', [$from, $to])->when($consultancyId, fn ($q, $c) => $q->where('o.consultancy_id', $c))
            ->selectRaw('r.currency, sum(r.amount_minor) AS refunded_minor, count(*) AS refunds')->groupBy('r.currency')->get()->keyBy('currency');
        $daily = $paid()->selectRaw("to_char(date_trunc('day', o.paid_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day, o.currency, sum(o.total_minor) AS gross_minor, count(*) AS orders")
            ->groupByRaw('1, o.currency')->orderBy('day')->get();
        $byTenant = $consultancyId ? collect() : $paid()->leftJoin('consultancies as c', 'c.id', '=', 'o.consultancy_id')
            ->selectRaw("c.public_id AS consultancy_id, COALESCE(c.name, 'Direct (no consultancy)') AS consultancy, o.currency, sum(o.total_minor) AS gross_minor, count(*) AS orders, count(DISTINCT o.user_id) AS paying_students")
            ->groupBy('c.public_id', 'c.name', 'o.currency')->orderByDesc('gross_minor')->get();
        $byProvider = $paid()->join('payment_attempts as pa', fn ($j) => $j->on('pa.order_id', '=', 'o.id')->where('pa.status', 'completed'))
            ->selectRaw('pa.provider, o.currency, sum(o.total_minor) AS gross_minor, count(*) AS orders')->groupBy('pa.provider', 'o.currency')->get();

        $ledger = DB::table('credit_ledger as l')->whereBetween('l.created_at', [$from, $to])
            ->when($consultancyId, fn ($q, $c) => $q->whereIn('l.user_id', DB::table('student_consultancy_links')->where('consultancy_id', $c)->select('student_id')))
            ->selectRaw("sum(l.delta) FILTER (WHERE l.reason = 'purchase') AS credits_sold,
                -sum(l.delta) FILTER (WHERE l.reason = 'session_start' AND l.credit_type = 'interview') AS interview_credits_used,
                -sum(l.delta) FILTER (WHERE l.reason = 'session_start' AND l.credit_type = 'demo') AS demos_used,
                sum(l.delta) FILTER (WHERE l.reason = 'session_refund') AS credits_refunded_platform_failure,
                sum(l.delta) FILTER (WHERE l.reason = 'admin_adjustment') AS credits_adjusted_by_staff")->first();

        $demoUsers = DB::table('credit_ledger')->where(['credit_type' => 'demo', 'reason' => 'session_start'])->whereBetween('created_at', [$from, $to])
            ->when($consultancyId, fn ($q, $c) => $q->whereIn('user_id', DB::table('student_consultancy_links')->where('consultancy_id', $c)->select('student_id')))
            ->distinct()->pluck('user_id');
        $converted = $demoUsers->isEmpty() ? 0 : DB::table('orders')->where('status', 'paid')->whereIn('user_id', $demoUsers)->distinct()->count('user_id');

        $int = fn ($v) => (int) ($v ?? 0);

        return [
            'from' => $from->toIso8601String(), 'to' => $to->toIso8601String(),
            'totals' => $totals->map(fn ($t) => ['currency' => $t->currency, 'orders' => $int($t->orders), 'gross_minor' => $int($t->gross_minor),
                'refunded_minor' => $int($refunds[$t->currency]->refunded_minor ?? 0), 'refunds' => $int($refunds[$t->currency]->refunds ?? 0),
                'net_minor' => $int($t->gross_minor) - $int($refunds[$t->currency]->refunded_minor ?? 0), 'paying_students' => $int($t->paying_students),
                'average_order_minor' => $t->orders ? intdiv($int($t->gross_minor), $int($t->orders)) : 0])->values(),
            'daily' => $daily->map(fn ($d) => ['day' => $d->day, 'currency' => $d->currency, 'gross_minor' => $int($d->gross_minor), 'orders' => $int($d->orders)])->values(),
            'by_consultancy' => $byTenant->map(fn ($t) => ['consultancy_id' => $t->consultancy_id, 'consultancy' => $t->consultancy, 'currency' => $t->currency,
                'gross_minor' => $int($t->gross_minor), 'orders' => $int($t->orders), 'paying_students' => $int($t->paying_students)])->values(),
            'by_provider' => $byProvider->map(fn ($p) => ['provider' => $p->provider, 'currency' => $p->currency, 'gross_minor' => $int($p->gross_minor), 'orders' => $int($p->orders)])->values(),
            'credits' => ['sold' => $int($ledger->credits_sold), 'interview_used' => $int($ledger->interview_credits_used), 'demos_used' => $int($ledger->demos_used),
                'refunded_for_platform_failures' => $int($ledger->credits_refunded_platform_failure), 'adjusted_by_staff' => $int($ledger->credits_adjusted_by_staff)],
            'demo_to_paid' => ['demo_students' => $demoUsers->count(), 'converted' => $converted,
                'rate' => $demoUsers->count() ? round($converted / $demoUsers->count(), 3) : null],
        ];
    }
}
