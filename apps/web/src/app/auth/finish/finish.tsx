"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { Banner, Button, Checkbox, Field, Input, NativeSelect } from "@repo/ui";
import { DIAL_CODES } from "../countries";
import { useStore } from "@/lib/store";
import { api, ApiError, type ApiUser } from "@/lib/api";
import { safeReturn } from "../sign-in/sign-in";

/** New student: name, country, consents (docs/spec/04 §3.1 ACC-2/ACC-3, 12 §5.1). Creates the account in core-api. */
export function Finish() {
  const sp = useSearchParams();
  const router = useRouter();
  const store = useStore();
  const viaGoogle = sp.get("via") === "google";
  const [first, setFirst] = React.useState(sp.get("first") ?? "");
  const [last, setLast] = React.useState(sp.get("last") ?? "");
  const [country, setCountry] = React.useState(DIAL_CODES.some((d) => d.iso2 === sp.get("country")) ? sp.get("country")! : "NP");
  const [email, setEmail] = React.useState(sp.get("email") ?? "");
  const [tips, setTips] = React.useState(false);
  const [terms, setTerms] = React.useState(false);
  const [ai, setAi] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formErr, setFormErr] = React.useState<React.ReactNode>(null);
  const [saving, setSaving] = React.useState(false);
  const returnTo = safeReturn(sp.get("return_to"));

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!first.trim()) er.first_name = "Enter your first name";
    if (!last.trim()) er.last_name = "Enter your last name";
    if (email && !/^\S+@\S+\.\S+$/.test(email)) er.email = "Enter a valid email address";
    if (!terms) er.accept_terms = "You need to accept the Terms and Privacy Policy to continue";
    if (!ai) er.accept_ai_processing = "Feedback on your answers needs AI processing. Please agree to continue";
    setErrors(er);
    setFormErr(null);
    if (Object.keys(er).length) return;
    setSaving(true);
    try {
      const r = await api<{ user: ApiUser }>("/api/auth/signup", { method: "POST", body: {
        first_name: first.trim(), last_name: last.trim(), country_iso2: country, email: viaGoogle ? null : email.trim() || null,
        accept_terms: terms, accept_ai_processing: ai, marketing_opt_in: tips,
      } });
      store.signIn(r.user);
      router.push(returnTo || "/dashboard");
    } catch (x) {
      const err = x as ApiError;
      setSaving(false);
      if (err.code === "validation_failed") { setErrors(err.fieldErrors()); return; }
      if (err.code === "signup_expired" || err.code === "phone_in_use") {
        setFormErr(<>{err.message} <Link href="/auth/sign-in" className="font-medium underline">Back to sign in</Link></>);
        return;
      }
      setFormErr(err.message);
    }
  };

  return (
    <form onSubmit={create} className="flex flex-col gap-5" noValidate>
      <div>
        <h1 className="text-2xl font-semibold">Finish setting up</h1>
        <p className="mt-1 text-muted">{viaGoogle ? "We've filled in what Google shared." : "Your number is verified. Just a few details."}</p>
      </div>
      {formErr && <Banner tone="danger">{formErr}</Banner>}
      <div className="grid grid-cols-2 gap-3">
        <Field id="first" label="First name" error={errors.first_name}><Input autoComplete="given-name" maxLength={100} value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
        <Field id="last" label="Last name" error={errors.last_name}><Input autoComplete="family-name" maxLength={100} value={last} onChange={(e) => setLast(e.target.value)} /></Field>
      </div>
      <Field id="country" label="Country you live in" error={errors.country_iso2}>
        <NativeSelect value={country} onChange={(e) => setCountry(e.target.value)}>{DIAL_CODES.map((d) => <option key={d.iso2} value={d.iso2}>{d.name}</option>)}</NativeSelect>
      </Field>
      <Field id="email" label={<>Email {!viaGoogle && <span className="font-normal text-muted">(optional)</span>}</>} hint={viaGoogle ? <span className="inline-flex items-center gap-1"><Lock className="size-3.5" />From your Google account</span> : "For receipts and reminders."} error={errors.email}>
        <Input type="email" autoComplete="email" maxLength={191} value={email} readOnly={viaGoogle} onChange={(e) => setEmail(e.target.value)} className={viaGoogle ? "bg-surface" : ""} />
      </Field>
      <div className="flex flex-col gap-3">
        <Consent checked={terms} onChange={setTerms} error={errors.accept_terms} id="terms">I agree to the <Link href="#" className="underline">Terms</Link> and <Link href="#" className="underline">Privacy Policy</Link></Consent>
        <Consent checked={ai} onChange={setAi} error={errors.accept_ai_processing} id="ai">I agree that the text of my interview answers is sent to an AI service to generate feedback. My name and contact details are not sent.</Consent>
        <Consent checked={tips} onChange={setTips} id="tips">Send me tips and updates (optional)</Consent>
      </div>
      <p className="text-xs text-muted">InterviewReady is an independent practice platform. It is not affiliated with any UK university, UK Visas and Immigration or the Home Office.</p>
      <Button type="submit" size="lg" loading={saving}>Create account</Button>
    </form>
  );
}

function Consent({ checked, onChange, error, id, children }: { checked: boolean; onChange: (v: boolean) => void; error?: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-start gap-3 text-sm">
        <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5" aria-describedby={error ? `${id}-err` : undefined} />
        <span>{children}</span>
      </label>
      {error && <p id={`${id}-err`} className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}
