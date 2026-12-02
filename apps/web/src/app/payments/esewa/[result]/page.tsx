"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { Button, Card } from "@repo/ui";
import { SignInGate } from "@/components/domain";
import { api, ApiError } from "@/lib/api";

interface Result { order: { id: string; status: string }; payment_status: string | null; message: string }
const PENDING_ORDER_KEY = "ir-pending-order";

/**
 * Where eSewa sends the student back (success_url / failure_url). The redirect itself is never trusted: success
 * relays eSewa's signed data to core-api, which confirms with eSewa's status API before adding any credit.
 */
export default function Page() {
  return <SignInGate reason="finish your payment"><React.Suspense><Return /></React.Suspense></SignInGate>;
}

function Return() {
  const { result } = useParams<{ result: string }>();
  const sp = useSearchParams();
  const [r, setR] = React.useState<Result | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  const check = React.useCallback(async () => {
    const data = sp.get("data");
    const orderId = (() => { try { return sessionStorage.getItem(PENDING_ORDER_KEY); } catch { return null; } })();
    try {
      if (result === "return" && data) setR((await api<{ data: Result }>("/api/v1/payments/esewa/return", { method: "POST", body: { data } })).data);
      else if (orderId) setR((await api<{ data: Result }>(`/api/v1/orders/${orderId}/check`, { method: "POST" })).data);
      else setErr("We couldn't find the payment you started.");
    } catch (e) { setErr((e as ApiError).message); }
  }, [result, sp]);

  React.useEffect(() => { void check(); }, [check]);
  React.useEffect(() => {
    if (r?.order.status === "paid") { try { sessionStorage.removeItem(PENDING_ORDER_KEY); } catch { /* ignore */ } }
  }, [r]);

  const paid = r?.order.status === "paid";
  const waiting = r && !paid && r.payment_status === "pending";
  return (
    <div className="container-page flex max-w-lg flex-col items-center gap-6 py-16 text-center">
      {!r && !err && <p className="flex items-center gap-2 text-muted"><Loader2 className="size-5 animate-spin" />Confirming your payment with eSewa…</p>}
      {(r || err) && (
        <Card className="flex w-full flex-col items-center gap-3 p-8">
          {paid ? <CheckCircle2 className="size-12 text-success" /> : waiting ? <Clock className="size-12 text-warning" /> : <XCircle className="size-12 text-danger" />}
          <h1 className="text-2xl font-semibold">{paid ? "Payment confirmed" : waiting ? "Waiting for eSewa" : "Payment not completed"}</h1>
          <p className="text-muted">{err ?? r?.message}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {paid && <Button asChild><Link href="/interviews/new">Start an interview</Link></Button>}
            {waiting && <Button onClick={() => { setR(null); void check(); }}>Check again</Button>}
            {!paid && <Button asChild variant="secondary"><Link href="/credits">Back to credits</Link></Button>}
          </div>
        </Card>
      )}
    </div>
  );
}
