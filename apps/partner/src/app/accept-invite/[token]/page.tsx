"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { Banner, Button, Card, Checkbox, Field, Input } from "@repo/ui";
import { api, ApiError } from "@/lib/api";
import { DISCLOSURE } from "@/components/shell";

type Invite = { consultancy: string; email: string; role_label: string; expires_at: string; has_account: boolean };

/** Accept a team invite: create the portal account (or confirm an existing one), then sign in and set up MFA. */
export default function AcceptInvite() {
  const { token } = useParams<{ token: string }>();
  const [inv, setInv] = React.useState<Invite | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [f, setF] = React.useState({ first_name: "", last_name: "", password: "", confirm: "", terms: false });
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    api<{ data: Invite }>(`/api/invites/${token}`).then((r) => setInv(r.data)).catch((e) => setErr((e as ApiError).message));
  }, [token]);

  const strongEnough = f.password.length >= 12 && /[A-Za-z]/.test(f.password) && /\d/.test(f.password);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await api(`/api/invites/${token}`, { method: "POST", body: { first_name: f.first_name, last_name: f.last_name, password: f.password, terms: f.terms } });
      location.assign(`/login?email=${encodeURIComponent(inv!.email)}`);
    } catch (x) { setErr((x as ApiError).message); } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-[calc(100dvh-49px)] place-items-center p-4">
      <Card className="w-full max-w-md p-6">
        {!inv && !err && <p className="text-muted">Checking your invite…</p>}
        {!inv && err && <Banner tone="danger" title="This invite can't be used">{err}</Banner>}
        {inv && (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-primary">You&apos;re invited</p>
              <h1 className="mt-1 text-xl font-semibold">Join {inv.consultancy}</h1>
              <p className="text-sm text-muted">as {inv.role_label} · {inv.email}</p>
            </div>
            {err && <Banner tone="danger">{err}</Banner>}
            {!inv.has_account && (
              <div className="grid grid-cols-2 gap-3">
                <Field id="fn" label="First name"><Input autoComplete="given-name" value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} required /></Field>
                <Field id="ln" label="Last name"><Input autoComplete="family-name" value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} required /></Field>
              </div>
            )}
            <Field id="pw" label={inv.has_account ? "Your portal password" : "Choose a password"} hint={inv.has_account ? undefined : "At least 12 characters, with letters and numbers."}>
              <Input type="password" autoComplete={inv.has_account ? "current-password" : "new-password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
            </Field>
            {!inv.has_account && (
              <Field id="pw2" label="Confirm password"><Input type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required /></Field>
            )}
            <label className="flex items-start gap-2 text-sm">
              <Checkbox checked={f.terms} onCheckedChange={(v) => setF({ ...f, terms: v === true })} className="mt-0.5" />
              <span>I agree to the terms of use and privacy notice. I will use students&apos; interview data only to help them prepare, and only while they share it.</span>
            </label>
            <p className="text-xs text-muted">{DISCLOSURE} Next you&apos;ll sign in and set up an authenticator app.</p>
            <Button type="submit" loading={busy} disabled={!f.terms || (inv.has_account ? !f.password : !strongEnough || f.password !== f.confirm || !f.first_name || !f.last_name)}>Accept invite</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
