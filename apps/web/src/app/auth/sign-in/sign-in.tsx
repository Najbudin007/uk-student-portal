"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Field, Input, NativeSelect, Banner } from "@repo/ui";
import { DIAL_CODES } from "../countries";
import { useStore, DEMO_USER } from "@/lib/store";

function GoogleIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden className="size-5"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.9A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7H2.1a11 11 0 0 0 0 10l3.7-2.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z"/></svg>;
}

export function SignIn() {
  const router = useRouter();
  const sp = useSearchParams();
  const store = useStore();
  const [iso, setIso] = React.useState("NP");
  const [num, setNum] = React.useState("");
  const [err, setErr] = React.useState<string>();
  const [loading, setLoading] = React.useState(false);
  const [google, setGoogle] = React.useState(false);
  const cc = DIAL_CODES.find((d) => d.iso2 === iso)!;
  const context = sp.get("context");
  const returnTo = sp.get("return_to") ?? "";

  const validate = (v: string) => (cc.len as readonly number[]).includes(v.replace(/\D/g, "").length) ? undefined : "Enter a valid mobile number";
  const format = (v: string) => v.replace(/\D/g, "").slice(0, 11).replace(/(\d{3})(\d{3})(\d+)/, "$1 $2 $3").trim();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er = validate(num);
    setErr(er);
    if (er) return;
    setLoading(true);
    await new Promise((r) => setTimeout(r, 700));
    store.setPendingPhone(`${cc.dial} ${num.replace(/\D/g, "")}`);
    router.push(`/auth/verify-code?country=${iso}${returnTo ? `&return_to=${encodeURIComponent(returnTo)}` : ""}`);
  };

  const continueWithGoogle = async () => {
    setGoogle(true);
    await new Promise((r) => setTimeout(r, 900));
    // Prototype: Google returns a new user → finish setup with name/email prefilled and locked (ACC-3).
    router.push(`/auth/finish?via=google&first=Asha&last=Gurung&email=asha.gurung@gmail.com${returnTo ? `&return_to=${encodeURIComponent(returnTo)}` : ""}`);
  };

  return (
    <div className="flex flex-col gap-6">
      {context && <Banner tone="info">Sign in to {context}.</Banner>}
      <div>
        <h1 className="text-2xl font-semibold">Sign in or create your account</h1>
        <p className="mt-1 text-muted">No password needed.</p>
      </div>
      <Button variant="secondary" size="lg" className="w-full" onClick={continueWithGoogle} loading={google}>{!google && <GoogleIcon />} Continue with Google</Button>
      <div className="flex items-center gap-3 text-sm text-muted"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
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
        <Button type="submit" size="lg" loading={loading}>Send code</Button>
      </form>
      <p className="text-xs text-muted">By continuing you agree to the <Link href="#" className="underline">Terms</Link> and <Link href="#" className="underline">Privacy Policy</Link>.</p>
      <div className="rounded-[12px] border border-dashed border-border p-3 text-xs text-muted">
        Prototype: any valid-length number works; the code is <b>000000</b> (wrong codes show the error state). Or{" "}
        <button className="font-medium text-primary underline" onClick={() => { store.signIn(DEMO_USER, { demo: true }); router.push(returnTo || "/dashboard"); }}>skip as Asha (returning user)</button>.
      </div>
    </div>
  );
}
