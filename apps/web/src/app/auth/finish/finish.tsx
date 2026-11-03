"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { Button, Checkbox, Field, Input, NativeSelect, Stepper, ToggleChip, Label } from "@repo/ui";
import { DIAL_CODES } from "../countries";
import { useStore } from "@/lib/store";
import type { DegreeLevel, StudentUser } from "@/lib/mock/types";
import { SUBJECT_GROUPS } from "@/lib/mock/data";

export function Finish() {
  const sp = useSearchParams();
  const router = useRouter();
  const store = useStore();
  const viaGoogle = sp.get("via") === "google";
  const [first, setFirst] = React.useState(sp.get("first") ?? "");
  const [last, setLast] = React.useState(sp.get("last") ?? "");
  const [country, setCountry] = React.useState(sp.get("country") ?? "NP");
  const [email, setEmail] = React.useState(sp.get("email") ?? "");
  const [tips, setTips] = React.useState(false);
  const [terms, setTerms] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [step, setStep] = React.useState<"form" | 0 | 1 | 2>("form");
  const [user, setUser] = React.useState<StudentUser | null>(null);
  // onboarding answers
  const [subjects, setSubjects] = React.useState<string[]>([]);
  const [level, setLevel] = React.useState<DegreeLevel | null>(null);
  const [intake, setIntake] = React.useState<number | null>(null);
  const [ielts, setIelts] = React.useState<number | null>(null);

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!first.trim()) er.first = "Enter your first name";
    if (!last.trim()) er.last = "Enter your last name";
    if (email && !/^\S+@\S+\.\S+$/.test(email)) er.email = "Enter a valid email address";
    if (!terms) er.terms = "You need to accept the terms to continue";
    setErrors(er);
    if (Object.keys(er).length) return;
    const c = DIAL_CODES.find((d) => d.iso2 === country)!;
    setUser({
      id: "01JNEWUSER" + Date.now(), first_name: first.trim(), last_name: last.trim(), email: email || null,
      phone_masked: store.pendingPhone ? store.pendingPhone.replace(/(\+\d+\s?\d{2})\d+(\d{2})$/, "$1•••••$2") : "", country: { iso2: c.iso2, name: c.name },
      timezone: "Asia/Kathmandu", sign_in_methods: viaGoogle ? ["google"] : ["phone"], test_scores: [],
      preferences: { subjects: [], degree_level: null, budget_tuition_max_minor: null, intake_month: null, intake_year: null, cities: [], qualification: null },
    });
    setStep(0);
  };

  const finish = () => {
    const u = user!;
    const done: StudentUser = {
      ...u,
      test_scores: ielts ? [{ test: "ielts_academic", overall: ielts, components: { listening: ielts, reading: ielts, writing: ielts, speaking: ielts }, is_official: false }] : [],
      preferences: { ...u.preferences, subjects, degree_level: level, intake_month: intake, intake_year: intake ? 2027 : null },
    };
    store.signIn(done);
    const sp2 = new URLSearchParams();
    subjects.forEach((s) => sp2.append("subject", s));
    if (level) sp2.set("degree_level", level);
    if (intake) sp2.set("intake_month", String(intake));
    if (ielts) sp2.set("ielts_overall", String(ielts));
    router.push(sp.get("return_to") || (sp2.toString() ? `/courses?${sp2}` : "/dashboard"));
  };

  if (step !== "form") {
    const cards = [
      { t: "What do you want to study?", body: (
        <div className="flex flex-wrap gap-2">{SUBJECT_GROUPS.flatMap((g) => g.children).slice(0, 10).map((s) => <ToggleChip key={s.slug} pressed={subjects.includes(s.slug)} onPressedChange={(v) => setSubjects((xs) => v ? [...xs, s.slug] : xs.filter((x) => x !== s.slug))}>{s.name}</ToggleChip>)}</div>
      ) },
      { t: "When do you want to start?", body: (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">{[["foundation", "Foundation"], ["undergraduate", "Bachelor's"], ["postgraduate_taught", "Master's"]].map(([v, l]) => <ToggleChip key={v} pressed={level === v} onPressedChange={(on) => setLevel(on ? (v as DegreeLevel) : null)}>{l}</ToggleChip>)}</div>
          <div className="flex flex-wrap gap-2">{[[1, "January 2027"], [5, "May 2027"], [9, "September 2027"]].map(([v, l]) => <ToggleChip key={v} pressed={intake === v} onPressedChange={(on) => setIntake(on ? (v as number) : null)}>{l}</ToggleChip>)}</div>
        </div>
      ) },
      { t: "Do you have an English test score?", body: (
        <div className="flex flex-col gap-3"><p className="text-sm text-muted">Add your IELTS overall. You can add each skill and PTE scores later.</p><Stepper label="IELTS overall" value={ielts} onChange={setIelts} min={4} max={9} step={0.5} /></div>
      ) },
    ];
    const card = cards[step]!;
    return (
      <div className="flex flex-col gap-6">
        <div className="flex gap-1" aria-hidden>{cards.map((_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-border"}`} />)}</div>
        <p className="text-sm text-muted">Step {step + 1} of 3 · optional</p>
        <h1 className="text-2xl font-semibold">{card.t}</h1>
        {card.body}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => (step < 2 ? setStep((step + 1) as 1 | 2) : finish())}>Skip</Button>
          <Button className="flex-1" onClick={() => (step < 2 ? setStep((step + 1) as 1 | 2) : finish())}>{step < 2 ? "Next" : "Show my courses"}</Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={create} className="flex flex-col gap-5" noValidate>
      <div>
        <h1 className="text-2xl font-semibold">Finish setting up</h1>
        <p className="mt-1 text-muted">{viaGoogle ? "We've filled in what Google shared." : "Your number is verified. Just a few details."}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field id="first" label="First name" error={errors.first}><Input autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
        <Field id="last" label="Last name" error={errors.last}><Input autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} /></Field>
      </div>
      <Field id="country" label="Country you live in">
        <NativeSelect value={country} onChange={(e) => setCountry(e.target.value)}>{DIAL_CODES.map((d) => <option key={d.iso2} value={d.iso2}>{d.name}</option>)}</NativeSelect>
      </Field>
      <Field id="email" label={<>Email {!viaGoogle && <span className="font-normal text-muted">(optional)</span>}</>} hint={viaGoogle ? <span className="inline-flex items-center gap-1"><Lock className="size-3.5" />From your Google account</span> : "For deadline reminders and receipts."} error={errors.email}>
        <Input type="email" autoComplete="email" value={email} readOnly={viaGoogle} onChange={(e) => setEmail(e.target.value)} className={viaGoogle ? "bg-surface" : ""} />
      </Field>
      <label className="flex items-start gap-3 text-sm"><Checkbox checked={tips} onCheckedChange={(v) => setTips(v === true)} className="mt-0.5" />Send me tips and updates</label>
      <div className="flex flex-col gap-1">
        <label className="flex items-start gap-3 text-sm"><Checkbox checked={terms} onCheckedChange={(v) => setTerms(v === true)} className="mt-0.5" aria-describedby={errors.terms ? "terms-err" : undefined} />I agree to the Terms and Privacy Policy</label>
        {errors.terms && <p id="terms-err" className="text-sm text-danger" role="alert">{errors.terms}</p>}
      </div>
      <Button type="submit" size="lg">Create account</Button>
      <Label className="sr-only">Form end</Label>
    </form>
  );
}
