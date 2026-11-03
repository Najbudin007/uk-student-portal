"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mic, Keyboard, CheckCircle2 } from "lucide-react";
import { Button, Card, Field, Input, NativeSelect, Segmented, Stepper, Switch, Tooltip, cn } from "@repo/ui";
import { FlagGate, SignInGate } from "@/components/domain";
import { INTERVIEW_TYPES, type InterviewTypeCode, type Declarations } from "@/lib/mock-ai/interview";
import { useAllShortlistItems, useStore } from "@/lib/store";
import { itemByCourseId } from "@/lib/search";
import { courseById, universityBySlug } from "@/lib/mock/data";
import { money } from "@/lib/format";

export function Setup() {
  return <SignInGate reason="practise interviews"><FlagGate flag="phase3.interview" title="Interview practice"><Inner /></FlagGate></SignInGate>;
}

function Inner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { user } = useStore();
  const items = useAllShortlistItems();
  const options = [...new Set([sp.get("course"), ...items.map((i) => i.course_id)].filter(Boolean) as string[])].map((id) => itemByCourseId(id)).filter(Boolean);
  const [type, setType] = React.useState<InterviewTypeCode>((sp.get("type") as InterviewTypeCode) ?? "uk_pre_cas");
  const [course, setCourse] = React.useState(options[0]?.course.id ?? "");
  const [d, setD] = React.useState<Declarations>({ funding_source: "family", sponsor_relation: "father", gap_years: 1, previous_refusals: false, home_country: user?.country.name ?? "Nepal" });
  const [mode, setMode] = React.useState<"voice" | "text">("text");
  const c = course ? courseById(course) : undefined;
  const u = c ? universityBySlug(c.university_slug) : undefined;
  const start = () => {
    try { sessionStorage.setItem("ir-interview-ctx", JSON.stringify({ type, course_id: course, declarations: d, mode })); } catch { /* ignore */ }
    router.push("/interviews/live");
  };
  return (
    <div className="container-page max-w-3xl py-6">
      <h1 className="text-2xl font-semibold">Set up your practice interview</h1>
      <p className="mb-6 text-muted">The interviewer uses verified facts about your course and what you tell us below — just like a real interviewer would.</p>
      <h2 className="mb-2 font-semibold">1. Interview type</h2>
      <div className="mb-6 grid gap-2 sm:grid-cols-2">
        {INTERVIEW_TYPES.map((t) => (
          <button key={t.code} type="button" onClick={() => setType(t.code)} aria-pressed={type === t.code} className={cn("flex flex-col gap-1 rounded-[12px] border p-4 text-left", type === t.code ? "border-primary bg-primary-soft/50" : "border-border hover:bg-surface")}>
            <span className="font-semibold">{t.name}</span><span className="text-xs text-muted">{t.who} · {t.minutes}</span><span className="text-sm text-muted">{t.explain}</span>
          </button>
        ))}
      </div>
      <h2 className="mb-2 font-semibold">2. Course</h2>
      {options.length ? (
        <NativeSelect aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value)} className="mb-2">{options.map((o) => <option key={o!.course.id} value={o!.course.id}>{o!.course.award} {o!.course.title} · {o!.university.name}</option>)}</NativeSelect>
      ) : <p className="mb-2 text-sm text-muted">Shortlist a course first so questions can be personalised.</p>}
      {c && u && <Card className="mb-6 p-3 text-sm text-muted">The interviewer knows: {u.city} · {c.modules.slice(0, 3).map((m) => m.name).join(", ")} · tuition {money(c.fees.find((f) => f.type === "tuition_international")?.amount_minor ?? 0)} (verified)</Card>}
      <h2 className="mb-2 font-semibold">3. Your situation</h2>
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Field id="fund" label="Who is funding your studies?"><NativeSelect value={d.funding_source} onChange={(e) => setD({ ...d, funding_source: e.target.value as Declarations["funding_source"] })}><option value="family">Family</option><option value="self">Myself</option><option value="loan">Education loan</option><option value="scholarship">Scholarship</option></NativeSelect></Field>
        <Field id="rel" label="Sponsor's relationship to you"><Input value={d.sponsor_relation} onChange={(e) => setD({ ...d, sponsor_relation: e.target.value })} /></Field>
        <Stepper label="Gap since last qualification (years)" value={d.gap_years} onChange={(v) => setD({ ...d, gap_years: v ?? 0 })} min={0} max={10} step={1} />
        <label className="flex items-center justify-between gap-2 text-sm">Previous visa refusal<Switch checked={d.previous_refusals} onCheckedChange={(v) => setD({ ...d, previous_refusals: v })} /></label>
      </div>
      <h2 className="mb-2 font-semibold">4. How do you want to answer?</h2>
      <Segmented label="Mode" value={mode} onChange={setMode} className="mb-3" options={[{ value: "voice", label: <span className="inline-flex items-center gap-1"><Mic className="size-4" />Voice</span> }, { value: "text", label: <span className="inline-flex items-center gap-1"><Keyboard className="size-4" />Text</span> }]} />
      {mode === "voice" && <p className="mb-4 flex items-center gap-1 text-sm text-success"><CheckCircle2 className="size-4" />Microphone and camera check passed (simulated). In the prototype you'll type your spoken answers.</p>}
      <div className="mt-4 flex justify-end">
        <Tooltip content={!course ? "Choose a course first" : "Ready"}><span><Button size="lg" disabled={!course} onClick={start}>Start interview</Button></span></Tooltip>
      </div>
    </div>
  );
}
