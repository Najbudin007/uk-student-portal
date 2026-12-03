"use client";
import { Card } from "@repo/ui";
import { money } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Revenue summary from verified, paid orders only. */
export function RevenueSummary({ r, showTenants = true }: { r: any; showTenants?: boolean }) {
  const t = r.totals[0] ?? { orders: 0, gross_minor: 0, refunded_minor: 0, net_minor: 0, paying_students: 0, average_order_minor: 0, currency: "NPR" };
  const max = Math.max(1, ...r.daily.map((d: any) => d.gross_minor));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {[["Gross", money(t.gross_minor, t.currency)], ["Net of refunds", money(t.net_minor, t.currency)], ["Paid orders", t.orders], ["Paying students", t.paying_students]].map(([l, v]) => (
          <Card key={String(l)} className="p-4"><p className="text-xs text-muted">{l}</p><p className="text-2xl font-semibold tabular-nums">{v}</p></Card>
        ))}
      </div>
      <Card className="p-5">
        <p className="mb-2 text-sm font-medium">Paid revenue per day</p>
        {r.daily.length ? (
          <div className="flex h-32 items-end gap-1" role="img" aria-label={`Daily revenue: ${r.daily.map((d: any) => `${d.day} ${money(d.gross_minor, d.currency)}`).join(", ")}`}>
            {r.daily.map((d: any) => <div key={d.day + d.currency} title={`${d.day}: ${money(d.gross_minor, d.currency)} (${d.orders} orders)`} className="flex-1 rounded-t bg-primary" style={{ height: `${(d.gross_minor / max) * 100}%` }} />)}
          </div>
        ) : <p className="text-sm text-muted">No paid orders in this period.</p>}
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        <Card className="p-4 text-sm">
          <p className="mb-2 font-medium">Credits</p>
          <p>Sold {r.credits.sold} · Interviews used {r.credits.interview_used} · Free demos used {r.credits.demos_used}</p>
          <p className="text-muted">Refunded for platform failures {r.credits.refunded_for_platform_failures} · Staff adjustments {r.credits.adjusted_by_staff}</p>
          <p className="mt-2">Demo → paid: {r.demo_to_paid.converted} of {r.demo_to_paid.demo_students}{r.demo_to_paid.rate != null ? ` (${Math.round(r.demo_to_paid.rate * 100)}%)` : ""}</p>
        </Card>
        <Card className="p-4 text-sm">
          <p className="mb-2 font-medium">By payment provider</p>
          {r.by_provider.length ? r.by_provider.map((p: any) => <p key={p.provider}>{p.provider}: {money(p.gross_minor, p.currency)} ({p.orders})</p>) : <p className="text-muted">—</p>}
          <p className="mt-2 text-muted">Average order {money(t.average_order_minor, t.currency)} · Refunds {t.refunds ?? 0}</p>
        </Card>
      </div>
      {showTenants && (
        <Card className="p-5">
          <p className="mb-2 text-sm font-medium">By consultancy</p>
          <table className="w-full text-sm"><tbody className="divide-y divide-border">{r.by_consultancy.map((c: any) => (
            <tr key={(c.consultancy_id ?? "direct") + c.currency}><td className="py-1.5">{c.consultancy}</td><td className="tabular-nums">{money(c.gross_minor, c.currency)}</td><td className="text-muted">{c.orders} orders · {c.paying_students} students</td></tr>
          ))}</tbody></table>
        </Card>
      )}
    </div>
  );
}
