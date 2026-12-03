"use client";
import * as React from "react";
import { CheckCircle2, Minus, Plus, Wallet } from "lucide-react";
import { Banner, Button, Card, cn, ShimmerText } from "@repo/ui";
import { Loading, PageTitle, SignInGate } from "@/components/domain";
import { formatDate } from "@/components/interview/ui";
import { api, ApiError } from "@/lib/api";
import { INDEPENDENCE } from "@/lib/legal";

interface Product { code: string; name: string; description: string | null; credits_granted: number; currency: string; amount_minor: number }
interface Order { id: string; status: string; currency: string; total_minor: number; created_at: string; paid_at: string | null }
interface Checkout { order: Order; payment: { provider: "esewa"; attempt_id: string; action: string; method: "POST"; fields: Record<string, string> } | null }

const PENDING_ORDER_KEY = "ir-pending-order";
const npr = (minor: number) => `NPR ${(minor / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default function Page() {
  return <SignInGate reason="buy interview credits"><Credits /></SignInGate>;
}

function Credits() {
  const [products, setProducts] = React.useState<Product[] | null>(null);
  const [credits, setCredits] = React.useState<{ demo: number; interview: number } | null>(null);
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [qty, setQty] = React.useState(1);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  const [checkout, setCheckout] = React.useState<Checkout | null>(null);

  React.useEffect(() => {
    Promise.all([api<{ data: Product[] }>("/api/v1/products"), api<{ data: { demo: number; interview: number } }>("/api/v1/me/credits"), api<{ data: Order[] }>("/api/v1/orders")])
      .then(([p, c, o]) => { setProducts(p.data); setCredits(c.data); setOrders(o.data); })
      .catch((e: ApiError) => setErr(e.message));
  }, []);
  React.useEffect(() => { if (checkout?.payment) formRef.current?.submit(); }, [checkout]);

  const buy = async (p: Product) => {
    setBusy(true);
    setErr(null);
    try {
      const key = `order-${crypto.randomUUID()}`;
      const r = await api<{ data: Checkout }>("/api/v1/orders", { method: "POST", body: { product: p.code, quantity: qty }, headers: { "Idempotency-Key": key } });
      if (!r.data.payment) throw new ApiError(409, "order_closed", "This order can no longer be paid. Please try again.");
      try { sessionStorage.setItem(PENDING_ORDER_KEY, r.data.order.id); } catch { /* ignore */ }
      setCheckout(r.data);   // auto-submits the signed form to eSewa
    } catch (e) {
      setErr((e as ApiError).message);
      setBusy(false);
    }
  };

  if (err && !products) return <div className="container-page py-10"><Banner tone="danger">{err}</Banner></div>;
  if (!products || !credits) return <Loading />;

  return (
    <div className="container-page flex max-w-5xl flex-col gap-8 pb-12">
      <PageTitle title="Interview credits" sub="One credit pays for one full mock interview with a detailed report.">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-4 rounded-[18px] border border-border bg-bg px-5 py-4 shadow-card">
            <span className="grid size-11 place-items-center rounded-[12px] bg-primary-soft text-primary"><Wallet className="size-5" /></span>
            <span className="flex flex-col leading-tight">
              <span className="font-display text-3xl font-semibold tabular-nums">{credits.interview}</span>
              <span className="text-sm text-muted">interview credit{credits.interview === 1 ? "" : "s"}</span>
            </span>
          </span>
          <p className="max-w-xs text-sm text-muted">{credits.demo > 0 ? "Plus your free demo, which you haven't used yet." : "Credits are valid for 12 months from purchase."}</p>
        </div>
      </PageTitle>
      {err && <Banner tone="danger">{err}</Banner>}
      {products.map((p) => (
        <Card key={p.code} className="grid overflow-hidden lg:grid-cols-[1.3fr_1fr]">
          <div className="flex flex-col gap-5 p-6 sm:p-8">
            <div className="flex flex-col gap-1">
              <h2 className="text-2xl font-semibold">{p.name}</h2>
              <p className="text-muted">{p.description}</p>
            </div>
            <ul className="flex flex-col gap-3">
              {["A full Pre-CAS or UKVI mock interview", "Scores for every criterion, each backed by quotes from your answers", "Red flags, what a strong answer would cover, and a prep plan", "Your transcripts and private recordings"].map((x) => (
                <li key={x} className="flex gap-3"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success"><CheckCircle2 className="size-3.5" /></span>{x}</li>
              ))}
            </ul>
            <p className="rounded-[14px] border border-border bg-surface p-4 text-sm" data-testid="refund-policy">
              <span className="font-medium">Payments are non-refundable.</span>{" "}
              If an interview can't be completed or evaluated because of a problem on our side, your credit is returned to your account automatically so you can take it again.
            </p>
          </div>
          <div className="flex flex-col justify-center gap-5 border-t border-border bg-surface p-6 sm:p-8 lg:border-l lg:border-t-0">
            <div className="flex flex-col gap-1">
              <span className="text-sm text-muted">Total</span>
              <span className="font-display text-5xl font-semibold tracking-tight tabular-nums">{npr(p.amount_minor * qty)}</span>
            </div>
            <div className="flex items-center gap-3" role="group" aria-label="Number of credits">
              <Button size="icon" variant="secondary" aria-label="Fewer" disabled={qty <= 1} onClick={() => setQty((q) => q - 1)}><Minus /></Button>
              <span className="w-10 text-center font-display text-2xl font-semibold tabular-nums">{qty}</span>
              <Button size="icon" variant="secondary" aria-label="More" disabled={qty >= 5} onClick={() => setQty((q) => q + 1)}><Plus /></Button>
              <span className="text-sm text-muted">credit{qty === 1 ? "" : "s"}</span>
            </div>
            <Button size="lg" className="h-13 w-full text-base" loading={busy} onClick={() => buy(p)}>{!busy && "Pay with eSewa"}</Button>
            <p className="text-xs text-muted">You'll be taken to eSewa to pay. We add your credits only after eSewa confirms the payment to us directly. {INDEPENDENCE}</p>
          </div>
        </Card>
      ))}
      {checkout?.payment && (
        <form ref={formRef} action={checkout.payment.action} method="POST" className="hidden">
          {Object.entries(checkout.payment.fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        </form>
      )}
      {busy && <p className="text-sm"><ShimmerText>Taking you to eSewa…</ShimmerText></p>}
      {orders.length > 0 && (
        <section>
          <h2 className="mb-3 text-2xl font-semibold">Purchase history</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-bg text-sm shadow-card">
            {orders.map((o) => (
              <li key={o.id} className="flex items-center gap-3 px-5 py-4">
                <span className="flex-1">{formatDate(o.created_at)}</span>
                <span>{npr(o.total_minor)}</span>
                <span className="w-24 text-right"><span className={cn("rounded-full px-2.5 py-1 text-xs font-medium capitalize", o.status === "paid" ? "bg-success-soft text-success" : "bg-surface-2 text-muted")}>{o.status}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
