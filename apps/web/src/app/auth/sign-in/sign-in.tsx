"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Field, Input, NativeSelect, Banner, IllustrationSignIn } from "@repo/ui";
import { DIAL_CODES } from "../countries";
import { useStore } from "@/lib/store";
import { api, ApiError } from "@/lib/api";
import { GoogleButton } from "./google-button";
import { Turnstile } from "@/components/turnstile";

export interface Challenge { challenge_id: string; expires_in: number; resend_after: number; channel: "sms" | "whatsapp" }
export const CHALLENGE_KEY = "ir-otp-challenge";

/** Only shown in development: real SMS needs a provider account (docs/spec/04 §3.4). */
const DEV_HINT = process.env.NEXT_PUBLIC_AUTH_DEV_HINT === "true";

export function SignIn() {
  const router = useRouter();
  const sp = useSearchParams();
  const store = useStore();
  const [iso, setIso] = React.useState("NP");
  const [num, setNum] = React.useState("");
  const [err, setErr] = React.useState<string>();
  const [formErr, setFormErr] = React.useState<string>();
  const [loading, setLoading] = React.useState(false);
  const [captcha, setCaptcha] = React.useState(false);
  const cc = DIAL_CODES.find((d) => d.iso2 === iso)!;
  const context = sp.get("context");
  const returnTo = safeReturn(sp.get("return_to"));

  React.useEffect(() => { if (store.hydrated && store.user) router.replace(returnTo || "/dashboard"); }, [store.hydrated, store.user, returnTo, router]);

  const validate = (v: string) => (cc.len as readonly number[]).includes(v.replace(/\D/g, "").length) ? undefined : "Enter a valid mobile number";
  const format = (v: string) => v.replace(/\D/g, "").slice(0, 11).replace(/(\d{3})(\d{3})(\d+)/, "$1 $2 $3").trim();

  const submit = async (e: React.FormEvent | null, captchaToken?: string) => {
    e?.preventDefault();
    const er = validate(num);
    setErr(er);
    setFormErr(undefined);
    if (er) return;
    setLoading(true);
    try {
      const r = await api<{ data: Challenge }>("/api/auth/otp/request", { method: "POST", body: { phone: num.replace(/\D/g, ""), country_iso2: iso, captcha_token: captchaToken } });
      setCaptcha(false);
      sessionStorage.setItem(CHALLENGE_KEY, JSON.stringify({ ...r.data, sent_at: Date.now() }));
      store.setPendingPhone(`${cc.dial} ${num.replace(/\D/g, "")}`);
      router.push(`/auth/verify-code?country=${iso}${returnTo ? `&return_to=${encodeURIComponent(returnTo)}` : ""}`);
    } catch (x) {
      const e2 = x as ApiError;
      if (e2.code === "phone_invalid") setErr(e2.message);
      else if (e2.code === "captcha_required") setCaptcha(true);
      else setFormErr(e2.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {context && <Banner tone="info">Sign in to {context}.</Banner>}
      <div className="flex flex-col items-center text-center">
        <IllustrationSignIn className="mb-4 w-40" />
        <h1 className="text-2xl font-semibold">Sign in or create your account</h1>
        <p className="mt-1 text-muted">No password needed.</p>
      </div>
      <GoogleButton returnTo={returnTo} onError={setFormErr} />
      <div className="flex items-center gap-3 text-sm text-muted"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
      {formErr && <Banner tone="danger">{formErr}</Banner>}
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium" id="phone-label">Mobile number</span>
          <div className="flex gap-2">
            <NativeSelect aria-label="Country code" className="w-[7.5rem] shrink-0" value={iso} onChange={(e) => setIso(e.target.value)}>
              {DIAL_CODES.map((d) => <option key={d.iso2} value={d.iso2}>{d.flag} {d.dial}</option>)}
            </NativeSelect>
            <Field id="phone" label={<span className="sr-only">Mobile number</span>} error={err} className="flex-1 gap-0">
              <Input type="tel" inputMode="tel" autoComplete="tel-national" placeholder={cc.example} value={num}
                onChange={(e) => { setNum(format(e.target.value)); if (err) setErr(undefined); }} onBlur={() => num && setErr(validate(num))} />
            </Field>
          </div>
          {!err && <p className="text-sm text-muted">We'll text you a 6-digit code.</p>}
        </div>
        {captcha && <Turnstile onToken={(t) => submit(null, t)} onError={(m) => { setCaptcha(false); setFormErr(m); }} />}
        <Button type="submit" size="lg" loading={loading} disabled={captcha}>Send code</Button>
      </form>
      <p className="text-xs text-muted">By continuing you agree to the <Link href="#" className="underline">Terms</Link> and <Link href="#" className="underline">Privacy Policy</Link>.</p>
      {DEV_HINT && (
        <div className="rounded-[12px] border border-dashed border-border p-3 text-xs text-muted">
          Development: no SMS provider is connected yet. Use <b>98 0000 0001</b>, <b>98 0000 0002</b> or <b>98 0000 0003</b> (Nepal) with code <b>000000</b>.
        </div>
      )}
    </div>
  );
}

/** Only same-site paths, so a crafted link can't send someone to another site after sign-in. */
export function safeReturn(v: string | null): string {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : "";
}
