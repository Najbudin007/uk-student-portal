"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Banner, Button, Field, Input, AuthFrame } from "@repo/ui";
import { api, ApiError } from "@/lib/api";
import { Qr } from "@/components/qr";

type Step = { mfa: "enrol"; mfa_token: string; secret: string; otpauth_url: string } | { mfa: "verify"; mfa_token: string };

/** Consultancy sign in: email + password, then a mandatory authenticator code (docs/spec/11 §2). */
export default function Login() {
  return <React.Suspense><LoginForm /></React.Suspense>;
}

function LoginForm() {
  const sp = useSearchParams();
  const [email, setEmail] = React.useState(sp.get("email") ?? "");
  const [password, setPassword] = React.useState("");
  const [code, setCode] = React.useState("");
  const [step, setStep] = React.useState<Step | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      if (!step) setStep((await api<{ data: Step }>("/api/auth/login", { method: "POST", body: { email, password } })).data);
      else { await api("/api/auth/mfa", { method: "POST", body: { mfa_token: step.mfa_token, code } }); location.assign("/"); }
    } catch (x) {
      const e2 = x as ApiError;
      setErr(e2.message);
      if (["mfa_expired", "mfa_locked"].includes(e2.code)) { setStep(null); setCode(""); }
    } finally { setBusy(false); }
  };

  return (
    <AuthFrame suffix="Partner" statement="See how your students are preparing" detail="Scores, reports and practice history, for the students who chose to share them with you.">
        <p className="text-xs font-medium text-primary">InterviewReady for consultancies</p>
        <h1 className="mb-6 mt-1 text-3xl font-semibold">{step ? "Authenticator code" : "Sign in"}</h1>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {err && <Banner tone="danger">{err}</Banner>}
          {!step ? (
            <>
              <Field id="email" label="Work email"><Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
              <Field id="password" label="Password"><Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
            </>
          ) : (
            <>
              {step.mfa === "enrol" && (
                <div className="flex flex-col items-center gap-2 rounded-md border border-border p-3 text-sm">
                  <p>Scan this with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…), then enter the 6-digit code.</p>
                  <Qr value={step.otpauth_url} label="Authenticator set-up code" size={168} />
                  <details className="w-full text-xs text-muted"><summary className="cursor-pointer">Can't scan? Enter this key</summary><code className="mt-1 block break-all">{step.secret}</code></details>
                </div>
              )}
              <Field id="code" label="6-digit code"><Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required /></Field>
            </>
          )}
          <Button type="submit" loading={busy} disabled={!!step && code.length !== 6}>{step ? "Verify" : "Continue"}</Button>
          {!step && <p className="text-xs text-muted">Access is by invitation from your consultancy&apos;s owner or from InterviewReady.</p>}
        </form>
    </AuthFrame>
  );
}
