"use client";
import * as React from "react";
import Link from "next/link";
import { Check, Pencil } from "lucide-react";
import { Button, Card, Field, Input, NativeSelect, ToggleChip, Stepper, Textarea, useToast, cn, Badge } from "@repo/ui";
import { FlagGate, SignInGate } from "@/components/domain";
import { useStore } from "@/lib/store";
import { SUBJECT_GROUPS, CITIES, DEGREE_LEVEL_LABEL } from "@/lib/mock/data";
import { completeness } from "@/lib/profile";
import { money } from "@/lib/format";
import type { DegreeLevel } from "@/lib/mock/types";

const STEPS = ["Academic", "Course goals", "Budget", "English", "Intake & places", "Career goals"] as const;

export default function Page() {
  return <SignInGate reason="build your profile"><FlagGate flag="phase2.matching" title="Your study profile"><Wizard /></FlagGate></SignInGate>;
}

function Wizard() {
  const s = useStore();
  const u = s.user!;
  const toast = useToast();
  const p = u.preferences;
  const [step, setStep] = React.useState<number | "summary">(0);
  const [qual, setQual] = React.useState(p.qualification?.name ?? "");
  const [grade, setGrade] = React.useState(p.qualification?.grade_normalised ?? 0);
  const [subjects, setSubjects] = React.useState(p.subjects);
  const [level, setLevel] = React.useState<DegreeLevel | "">(p.degree_level ?? "");
  const [budget, setBudget] = React.useState(p.budget_tuition_max_minor ? p.budget_tuition_max_minor / 100 : 0);
  const [living, setLiving] = React.useState(700);
  const [cities, setCities] = React.useState(p.cities);
  const [intake, setIntake] = React.useState(p.intake_month ?? 9);
  const [career, setCareer] = React.useState("Data scientist at a fintech company, then return to Nepal to lead an analytics team.");
  const [workYears, setWorkYears] = React.useState<number | null>(1);
  const ielts = u.test_scores.find((t) => t.test === "ielts_academic");

  const save = (next: number | "summary") => {
    s.updateUser({ preferences: { ...p, subjects, degree_level: level || null, budget_tuition_max_minor: budget ? budget * 100 : null, intake_month: intake, intake_year: 2027, cities,
      qualification: qual ? { name: qual, grade_text: `${grade}%`, grade_normalised: grade } : null } });
    setStep(next);
  };
  const { pct } = completeness(u);

  if (step === "summary") return (
    <div className="container-page max-w-2xl py-6">
      <h1 className="text-2xl font-semibold">Your profile</h1>
      <p className="mb-4 text-muted">{pct}% complete. Your matches update automatically when you change anything.</p>
      <Card className="divide-y divide-border">
        {[
          ["Academic", qual ? `${qual}, ${grade}%` : "Not added"],
          ["Course goals", `${level ? DEGREE_LEVEL_LABEL[level] : "Any level"} · ${subjects.map((x) => SUBJECT_GROUPS.flatMap((g) => g.children).find((c) => c.slug === x)?.name).join(", ") || "No subjects"}`],
          ["Budget", budget ? `${money(budget * 100)} tuition / year · ${money(living * 100)} living / month` : "Not set"],
          ["English", ielts ? `IELTS ${ielts.overall.toFixed(1)} (${ielts.is_official ? "official" : "estimate"})` : "Not added"],
          ["Intake & places", `${["", "January", "", "", "", "May", "", "", "", "September"][intake]} 2027 · ${cities.length ? cities.map((c) => CITIES.find((x) => x.slug === c)?.label).join(", ") : "Anywhere in the UK"}`],
          ["Career goals", career || "Not added"],
        ].map(([k, v], i) => (
          <div key={k} className="flex items-start gap-3 p-4">
            <Check className="mt-0.5 size-5 text-success" />
            <div className="flex-1"><p className="font-medium">{k}</p><p className="text-sm text-muted">{v}</p></div>
            <Button variant="ghost" size="sm" onClick={() => setStep(i)}><Pencil /> Edit</Button>
          </div>
        ))}
      </Card>
      <Button asChild className="mt-4"><Link href="/matches">See my matches</Link></Button>
    </div>
  );

  const body = [
    <div key="0" className="flex flex-col gap-4">
      <Field id="qual" label="Highest qualification"><Input value={qual} onChange={(e) => setQual(e.target.value)} placeholder="e.g. BSc CSIT (4-year)" /></Field>
      <Field id="grade" label="Grade (percentage)" hint="We convert CGPA and other grades to a percentage using your country's scheme."><Input inputMode="numeric" value={grade || ""} onChange={(e) => setGrade(Number(e.target.value.replace(/\D/g, "")) || 0)} placeholder="e.g. 72" /></Field>
      <Stepper label="Years of work experience" value={workYears} onChange={setWorkYears} min={0} max={20} step={1} />
    </div>,
    <div key="1" className="flex flex-col gap-4">
      <Field id="lvl" label="Degree level"><NativeSelect value={level} onChange={(e) => setLevel(e.target.value as DegreeLevel)}><option value="">Choose…</option>{(["foundation", "pre_masters", "undergraduate", "postgraduate_taught"] as DegreeLevel[]).map((l) => <option key={l} value={l}>{DEGREE_LEVEL_LABEL[l]}</option>)}</NativeSelect></Field>
      <p className="text-sm font-medium">Subjects (up to 3)</p>
      <div className="flex flex-wrap gap-2">{SUBJECT_GROUPS.flatMap((g) => g.children).map((c) => <ToggleChip key={c.slug} pressed={subjects.includes(c.slug)} onPressedChange={(v) => setSubjects((xs) => (v ? [...xs, c.slug].slice(-3) : xs.filter((x) => x !== c.slug)))}>{c.name}</ToggleChip>)}</div>
    </div>,
    <div key="2" className="flex flex-col gap-4">
      <Field id="budget" label="Maximum tuition per year (£)" hint="We'll also show courses up to 15% over, clearly flagged."><Input inputMode="numeric" value={budget || ""} onChange={(e) => setBudget(Number(e.target.value.replace(/\D/g, "")) || 0)} placeholder="18000" /></Field>
      <Field id="living" label="Living budget per month, excluding rent (£)"><Input inputMode="numeric" value={living || ""} onChange={(e) => setLiving(Number(e.target.value.replace(/\D/g, "")) || 0)} /></Field>
    </div>,
    <div key="3" className="flex flex-col gap-3">
      {ielts ? <Card className="p-4"><p className="font-medium">IELTS Academic {ielts.overall.toFixed(1)}</p><p className="text-sm text-muted">L {ielts.components.listening} · R {ielts.components.reading} · W {ielts.components.writing} · S {ielts.components.speaking}</p></Card> : <p className="text-sm text-muted">No score yet.</p>}
      <Button asChild variant="secondary" className="self-start"><Link href="/account#scores">{ielts ? "Update scores" : "Add a score"}</Link></Button>
      <p className="text-sm text-muted">Don't have a test yet? Take a free diagnostic in IELTS practice to get an estimate.</p>
    </div>,
    <div key="4" className="flex flex-col gap-4">
      <p className="text-sm font-medium">Target intake</p>
      <div className="flex gap-2">{[[1, "January"], [5, "May"], [9, "September"]].map(([v, l]) => <ToggleChip key={v} pressed={intake === v} onPressedChange={() => setIntake(v as number)}>{l} 2027</ToggleChip>)}</div>
      <p className="text-sm font-medium">Preferred cities <span className="font-normal text-muted">(optional — a preference, not a filter)</span></p>
      <div className="flex flex-wrap gap-2">{CITIES.map((c) => <ToggleChip key={c.slug} pressed={cities.includes(c.slug)} onPressedChange={(v) => setCities((xs) => (v ? [...xs, c.slug] : xs.filter((x) => x !== c.slug)))}>{c.label}</ToggleChip>)}</div>
    </div>,
    <div key="5" className="flex flex-col gap-4">
      <Field id="career" label="What do you want to do after you graduate?" hint="This helps the AI explain why a course fits, and personalises interview practice."><Textarea value={career} onChange={(e) => setCareer(e.target.value)} /></Field>
    </div>,
  ][step as number];

  return (
    <div className="container-page max-w-xl py-6">
      <div className="mb-2 flex gap-1" aria-hidden>{STEPS.map((_, i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= (step as number) ? "bg-primary" : "bg-border")} />)}</div>
      <div className="mb-6 flex items-center justify-between text-sm text-muted">
        <span>Step {(step as number) + 1} of 6</span>
        <button className="font-medium text-primary hover:underline" onClick={() => { save(step as number); toast({ title: "Saved. Come back any time." }); }}>Save and continue later</button>
      </div>
      <h1 className="mb-4 text-2xl font-semibold">{STEPS[step as number]}</h1>
      {body}
      <div className="mt-8 flex gap-2">
        {(step as number) > 0 && <Button variant="secondary" onClick={() => save((step as number) - 1)}>Back</Button>}
        <Button className="flex-1" onClick={() => save((step as number) < 5 ? (step as number) + 1 : "summary")}>{(step as number) < 5 ? "Save and continue" : "Finish"}</Button>
      </div>
      <p className="mt-4 text-center text-xs text-muted"><Badge tone="primary" icon={false}>{pct}%</Badge> Each step saves on its own.</p>
    </div>
  );
}
