"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button, OtpInput, Banner } from "@repo/ui";
import { useStore } from "@/lib/store";
import { api, ApiError, type ApiUser } from "@/lib/api";
import { CHALLENGE_KEY, safeReturn, type Challenge } from "../sign-in/sign-in";

type Stored = Challenge & { sent_at: number };
const load = (): Stored | null => { try { return JSON.parse(sessionStorage.getItem(CHALLENGE_KEY) ?? "null") as Stored | null; } catch { return null; } };

export function VerifyCode() {
  const router = useRouter();
  const sp = useSearchParams();
  const store = useStore();
  const [challenge, setChallenge] = React.useState<Stored | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [locked, setLocked] = React.useState(false);
  const [errKey, setErrKey] = React.useState(0);
  const [verifying, setVerifying] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [now, setNow] = React.useState(() => Date.now());
  const returnTo = safeReturn(sp.get("return_to"));

  React.useEffect(() => {
    const c = load();
    if (!c) { router.replace("/auth/sign-in"); return; }
    setChallenge(c);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [router]);

  if (!challenge) return <div className="min-h-40" />;
  const phone = store.pendingPhone ?? "";
  const masked = phone.replace(/(\+\d+\s?\d{2})\d+(\d{2})$/, "$1•••••$2");
  const resendIn = Math.max(0, Math.ceil((challenge.sent_at + challenge.resend_after * 1000 - now) / 1000));

  const verify = async (code: string) => {
    setVerifying(true);
    setErr(null);
    try {
      const r = await api<{ is_new_user: boolean; user?: ApiUser }>("/api/auth/otp/verify", { method: "POST", body: { challenge_id: challenge.challenge_id, code } });
      sessionStorage.removeItem(CHALLENGE_KEY);
      if (r.is_new_user) {
        router.push(`/auth/finish?via=phone&country=${sp.get("country") ?? "NP"}${returnTo ? `&return_to=${encodeURIComponent(returnTo)}` : ""}`);
        return;
      }
      store.signIn(r.user!);
      router.push(returnTo || "/dashboard");
    } catch (x) {
      const e = x as ApiError;
      setVerifying(false);
      setErrKey((k) => k + 1);
      if (e.code === "otp_locked") { setLocked(true); return; }
      if (e.code === "otp_invalid" && typeof e.details.attempts_remaining === "number") {
        const n = e.details.attempts_remaining;
        setErr(n > 0 ? `That code didn't match. ${n} ${n === 1 ? "try" : "tries"} left.` : e.message);
        return;
      }
      setErr(e.message);
    }
  };

  const resend = async () => {
    setResending(true);
    setErr(null);
    try {
      const r = await api<{ data: Challenge }>("/api/auth/otp/resend", { method: "POST", body: { challenge_id: challenge.challenge_id } });
      const next = { ...r.data, sent_at: Date.now() };
      sessionStorage.setItem(CHALLENGE_KEY, JSON.stringify(next));
      setChallenge(next);
      setErrKey((k) => k + 1);
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setResending(false);
    }
  };

  if (locked) return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Too many attempts</h1>
      <Banner tone="danger">For your security, sign-in with this number is paused for an hour. You can try again later.</Banner>
      <Button asChild><Link href="/auth/sign-in">Back to sign in</Link></Button>
    </div>
  );

  const mm = `${Math.floor(resendIn / 60)}:${String(resendIn % 60).padStart(2, "0")}`;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Enter your code</h1>
        <p className="mt-1 text-muted">Sent by text to <b className="text-text">{masked || "your phone"}</b> <Link href="/auth/sign-in" className="ml-1 font-medium text-primary hover:underline">Change number</Link></p>
      </div>
      <OtpInput key={errKey} onComplete={verify} error={!!err} disabled={verifying} label="6-digit code" />
      <div aria-live="polite" className="min-h-6 text-sm">
        {verifying ? <span className="inline-flex items-center gap-2 text-muted"><Loader2 className="size-4 animate-spin" />Checking…</span> : err && <span className="text-danger">{err}</span>}
      </div>
      <div className="flex flex-col gap-2 text-sm">
        {resendIn > 0 ? <span className="text-muted">Resend code in {mm}</span> : (
          <button className="self-start font-medium text-primary hover:underline disabled:opacity-60" disabled={resending} onClick={resend}>{resending ? "Sending…" : "Resend code"}</button>
        )}
      </div>
      <p className="text-xs text-muted">Codes expire after 5 minutes. Never share your code with anyone.</p>
    </div>
  );
}
