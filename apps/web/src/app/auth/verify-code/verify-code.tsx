"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button, OtpInput, Banner } from "@repo/ui";
import { useStore } from "@/lib/store";

const RESEND_STEPS = [30, 60, 120];

export function VerifyCode() {
  const router = useRouter();
  const sp = useSearchParams();
  const store = useStore();
  const [left, setLeft] = React.useState(5);
  const [err, setErr] = React.useState<string | null>(null);
  const [errKey, setErrKey] = React.useState(0);
  const [verifying, setVerifying] = React.useState(false);
  const [sends, setSends] = React.useState(0);
  const [countdown, setCountdown] = React.useState(RESEND_STEPS[0]!);
  const [channel, setChannel] = React.useState<"sms" | "whatsapp">("sms");
  const phone = store.pendingPhone ?? "+977 9800000012";
  const masked = phone.replace(/(\+\d+\s?\d{2})\d+(\d{2})$/, "$1•••••$2");

  React.useEffect(() => { const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000); return () => clearInterval(t); }, [sends]);

  const verify = async (code: string) => {
    setVerifying(true);
    await new Promise((r) => setTimeout(r, 600));
    setVerifying(false);
    if (code !== "000000") {
      const n = left - 1;
      setLeft(n);
      setErr(n <= 0 ? "locked" : `That code didn't match. ${n} ${n === 1 ? "try" : "tries"} left.`);
      setErrKey((k) => k + 1);
      return;
    }
    const ret = sp.get("return_to");
    router.push(`/auth/finish?via=phone&country=${sp.get("country") ?? "NP"}${ret ? `&return_to=${encodeURIComponent(ret)}` : ""}`);
  };

  if (err === "locked") return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Too many attempts</h1>
      <Banner tone="danger">Try again in 59 minutes, or continue with Google.</Banner>
      <Button asChild><Link href="/auth/sign-in">Back to sign in</Link></Button>
    </div>
  );

  const mm = `${Math.floor(countdown / 60)}:${String(countdown % 60).padStart(2, "0")}`;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Enter your code</h1>
        <p className="mt-1 text-muted">Sent by {channel === "sms" ? "text" : "WhatsApp"} to <b className="text-text">{masked}</b> <Link href="/auth/sign-in" className="ml-1 font-medium text-primary hover:underline">Change number</Link></p>
      </div>
      <OtpInput key={errKey} onComplete={verify} error={!!err} disabled={verifying} label="6-digit code" />
      <div aria-live="polite" className="min-h-6 text-sm">
        {verifying ? <span className="inline-flex items-center gap-2 text-muted"><Loader2 className="size-4 animate-spin" />Checking…</span> : err && <span className="text-danger">{err}</span>}
      </div>
      <div className="flex flex-col gap-2 text-sm">
        {countdown > 0 ? <span className="text-muted">Resend code in {mm}</span> : (
          <button className="self-start font-medium text-primary hover:underline" onClick={() => { const n = sends + 1; setSends(n); setCountdown(RESEND_STEPS[Math.min(n, 2)]!); }}>Resend code</button>
        )}
        {sends > 0 && channel === "sms" && <span>Didn't get it? <button className="font-medium text-primary hover:underline" onClick={() => { setChannel("whatsapp"); setCountdown(60); }}>Send via WhatsApp</button></span>}
      </div>
      <p className="text-xs text-muted">Prototype: enter <b>000000</b>. Codes expire after 5 minutes.</p>
    </div>
  );
}
