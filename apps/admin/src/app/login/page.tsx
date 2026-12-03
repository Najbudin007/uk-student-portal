"use client";
import * as React from "react";
import { Banner, Button, Field, Input, AuthFrame } from "@repo/ui";
import { api, ApiError } from "@/lib/api";

type Step = { mfa: "enrol"; mfa_token: string; secret: string; otpauth_url: string } | { mfa: "verify"; mfa_token: string };

/** Staff sign in: email + password, then a mandatory authenticator code (docs/spec/03 §5). */
export default function Login() {
  const [email, setEmail] = React.useState("");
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
      else { await api("/api/auth/mfa", { method: "POST", body: { mfa_token: step.mfa_token, code } }); location.assign("/reviews"); }
    } catch (x) { setErr((x as ApiError).message); } finally { setBusy(false); }
  };

  return (
    <AuthFrame suffix="Admin" statement="Keep every score fair and every source checked" detail="Review queue, question bank, calibration and university patterns, for staff only.">
        <h1 className="mb-6 text-3xl font-semibold">Staff sign in</h1>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {err && <Banner tone="danger">{err}</Banner>}
          {!step ? (
            <>
              <Field id="email" label="Email"><Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
              <Field id="password" label="Password"><Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
            </>
          ) : (
            <>
              {step.mfa === "enrol" && (
                <Banner tone="info" title="Set up your authenticator">
                  Add this key to your authenticator app, then enter the 6-digit code. <code className="mt-1 block break-all text-xs">{step.secret}</code>
                  <a href={step.otpauth_url} className="text-xs underline">Open in authenticator app</a>
                </Banner>
              )}
              <Field id="code" label="Authenticator code"><Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required /></Field>
            </>
          )}
          <Button type="submit" loading={busy}>{step ? "Verify" : "Continue"}</Button>
        </form>
    </AuthFrame>
  );
}
