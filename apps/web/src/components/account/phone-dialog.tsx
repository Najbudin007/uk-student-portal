"use client";
import * as React from "react";
import { Banner, Button, Dialog, DialogContent, Field, Input, NativeSelect, OtpInput } from "@repo/ui";
import { api, ApiError, type ApiUser } from "@/lib/api";
import { DIAL_CODES } from "@/app/auth/countries";

/** Add a phone (ACC-6) or change it (ACC-7; the caller gets a re-auth token first). */
export function PhoneDialog({ changing, reauthToken, onDone }: { changing: boolean; reauthToken: string | null; onDone: (user: ApiUser | null) => void }) {
  const [iso, setIso] = React.useState("NP");
  const [num, setNum] = React.useState("");
  const [challenge, setChallenge] = React.useState<string | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [key, setKey] = React.useState(0);
  const cc = DIAL_CODES.find((d) => d.iso2 === iso)!;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = await api<{ data: { challenge_id: string } }>("/api/v1/me/phone/otp/request", { method: "POST", body: { phone: num.replace(/\D/g, ""), country_iso2: iso } });
      setChallenge(r.data.challenge_id);
    } catch (x) { setErr((x as ApiError).message); }
    finally { setBusy(false); }
  };
  const verify = async (code: string) => {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ data: ApiUser }>("/api/v1/me/phone/verify", { method: "POST", body: { challenge_id: challenge, code, reauth_token: reauthToken } });
      onDone(r.data);
    } catch (x) {
      const e2 = x as ApiError;
      setErr(e2.message); setKey((k) => k + 1); setBusy(false);
      if (e2.code === "reauth_required") setChallenge(null);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onDone(null); }}>
      <DialogContent title={changing ? "Change your phone number" : "Add a phone number"}
        description={changing ? "We'll text a code to your new number. Your other devices will be signed out." : "You'll be able to sign in with it too."}>
        <div className="flex flex-col gap-4">
          {err && <Banner tone="danger">{err}</Banner>}
          {!challenge ? (
            <form onSubmit={send} className="flex flex-col gap-3">
              <div className="flex gap-2">
                <NativeSelect aria-label="Country code" className="w-[7.5rem] shrink-0" value={iso} onChange={(e) => setIso(e.target.value)}>
                  {DIAL_CODES.map((d) => <option key={d.iso2} value={d.iso2}>{d.flag} {d.dial}</option>)}
                </NativeSelect>
                <Field id="new-phone" label={<span className="sr-only">New mobile number</span>} className="flex-1 gap-0">
                  <Input type="tel" inputMode="tel" placeholder={cc.example} value={num} onChange={(e) => setNum(e.target.value)} />
                </Field>
              </div>
              <Button type="submit" loading={busy}>Send code</Button>
            </form>
          ) : (
            <>
              <p className="text-sm">Enter the code we sent to {cc.dial} {num}.</p>
              <OtpInput key={key} onComplete={verify} error={!!err} disabled={busy} label="6-digit code" />
            </>
          )}
          <Button variant="ghost" onClick={() => onDone(null)}>Cancel</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
