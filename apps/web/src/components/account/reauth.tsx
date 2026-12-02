"use client";
import * as React from "react";
import { Loader2 } from "lucide-react";
import { Banner, Button, Dialog, DialogContent, OtpInput } from "@repo/ui";
import { api, ApiError } from "@/lib/api";
import type { ApiUser as StudentUser } from "@/lib/api";
import { GoogleIdentityButton } from "@/components/google-identity";

type Pending = { action: string; resolve: (token: string | null) => void };

/**
 * "Confirm it's you" before sensitive actions (docs/spec/03 §5). Code by text if the student has a phone, otherwise
 * Google. Returns a single-use re-auth token valid for 5 minutes, or null if cancelled.
 *   const reauth = useReauth(user);  const token = await reauth.confirm("delete your account");  …  {reauth.dialog}
 */
export function useReauth(user: StudentUser) {
  const [pending, setPending] = React.useState<Pending | null>(null);
  const confirm = React.useCallback((action: string) => new Promise<string | null>((resolve) => setPending({ action, resolve })), []);
  const close = (token: string | null) => { pending?.resolve(token); setPending(null); };
  const dialog = pending ? <ReauthDialog user={user} action={pending.action} onDone={close} /> : null;
  return { confirm, dialog };
}

function ReauthDialog({ user, action, onDone }: { user: StudentUser; action: string; onDone: (token: string | null) => void }) {
  const hasPhone = user.sign_in_methods.includes("phone");
  const [challenge, setChallenge] = React.useState<string | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [key, setKey] = React.useState(0);

  const send = async () => {
    setBusy(true); setErr(null);
    try { setChallenge((await api<{ data: { challenge_id: string } }>("/api/v1/me/reauth/otp/request", { method: "POST", body: {} })).data.challenge_id); }
    catch (x) { setErr((x as ApiError).message); }
    finally { setBusy(false); }
  };
  const verify = async (code: string) => {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ data: { reauth_token: string } }>("/api/v1/me/reauth/otp/verify", { method: "POST", body: { challenge_id: challenge, code } });
      onDone(r.data.reauth_token);
    } catch (x) {
      const e = x as ApiError;
      setErr(typeof e.details.attempts_remaining === "number" && e.details.attempts_remaining > 0 ? `That code didn't match. ${e.details.attempts_remaining} tries left.` : e.message);
      setKey((k) => k + 1);
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onDone(null); }}>
      <DialogContent title="Confirm it's you" description={`For your security, confirm it's you before you ${action}.`}>
        <div className="flex flex-col gap-4">
          {err && <Banner tone="danger">{err}</Banner>}
          {hasPhone ? (
            !challenge ? (
              <Button onClick={send} loading={busy}>Text a code to {user.phone_masked}</Button>
            ) : (
              <>
                <p className="text-sm">Enter the 6-digit code we sent to {user.phone_masked}.</p>
                <OtpInput key={key} onComplete={verify} error={!!err} disabled={busy} label="6-digit code" />
                {busy && <p className="inline-flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" />Checking…</p>}
              </>
            )
          ) : (
            <GoogleIdentityButton text="signin_with" onError={setErr} onCredential={async (credential) => {
              try {
                const r = await api<{ data: { reauth_token: string } }>("/api/auth/google/reauth", { method: "POST", body: { credential } });
                onDone(r.data.reauth_token);
              } catch (x) { setErr((x as ApiError).message); }
            }} />
          )}
          <Button variant="ghost" onClick={() => onDone(null)}>Cancel</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
