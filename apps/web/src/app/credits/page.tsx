"use client";
import * as React from "react";
import { CheckCircle2, Loader2, Minus, Plus, Wallet } from "lucide-react";
import { Banner, Button, Card, cn } from "@repo/ui";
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
    <div className="container-page flex max-w-3xl flex-col gap-8 pb-12">
      <PageTitle title="Interview credits" sub="One credit pays for one full mock interview with a detailed report." />
      <Card className="flex items-center gap-4 p-5">
        <Wallet className="size-8 text-primary" />
        <div className="flex-1">
          <p className="text-2xl font-semibold">{credits.interview} interview credit{credits.interview === 1 ? "" : "s"}</p>
          <p className="text-sm text-muted">{credits.demo > 0 ? "Plus your free demo, which you haven't used yet." : "Credits are valid for 12 months from purchase."}</p>
        </div>
      </Card>
      {err && <Banner tone="danger">{err}</Banner>}
      {products.map((p) => (
        <Card key={p.code} className="flex flex-col gap-4 p-6">
          <div>
            <p className="text-lg font-semibold">{p.name}</p>
            <p className="text-sm text-muted">{p.description}</p>
          </div>
          <ul className="flex flex-col gap-1.5 text-sm">
            {["A full Pre-CAS or UKVI mock interview", "Scores for every criterion, each backed by quotes from your answers", "Red flags, what a strong answer would cover, and a prep plan", "Your transcripts and private recordings"].map((x) => (
              <li key={x} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />{x}</li>
            ))}
          </ul>
          <p className="rounded-md border border-border bg-surface-2 p-3 text-sm" data-testid="refund-policy">
            <span className="font-medium">Payments are non-refundable.</span>{" "}
            If an interview can't be completed or evaluated because of a problem on our side, your credit is returned to your account automatically so you can take it again.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2" role="group" aria-label="Number of credits">
              <Button size="icon" variant="secondary" aria-label="Fewer" disabled={qty <= 1} onClick={() => setQty((q) => q - 1)}><Minus /></Button>
              <span className="w-8 text-center text-lg font-semibold tabular-nums">{qty}</span>
              <Button size="icon" variant="secondary" aria-label="More" disabled={qty >= 5} onClick={() => setQty((q) => q + 1)}><Plus /></Button>
            </div>
            <p className="text-xl font-semibold">{npr(p.amount_minor * qty)}</p>
            <Button size="lg" className="ml-auto" loading={busy} onClick={() => buy(p)}>{!busy && "Pay with eSewa"}</Button>
          </div>
          <p className="text-xs text-muted">You'll be taken to eSewa to pay. We add your credits only after eSewa confirms the payment to us directly. {INDEPENDENCE}</p>
        </Card>
      ))}
      {checkout?.payment && (
        <form ref={formRef} action={checkout.payment.action} method="POST" className="hidden">
          {Object.entries(checkout.payment.fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        </form>
      )}
      {busy && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" />Taking you to eSewa…</p>}
      {orders.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Purchase history</h2>
          <ul className="divide-y divide-border rounded-[12px] border border-border text-sm">
            {orders.map((o) => (
              <li key={o.id} className="flex items-center gap-3 p-3">
                <span className="flex-1">{formatDate(o.created_at)}</span>
                <span>{npr(o.total_minor)}</span>
                <span className={cn("w-24 text-right font-medium capitalize", o.status === "paid" ? "text-success" : "text-muted")}>{o.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
