"use client";
import * as React from "react";
import Link from "next/link";
import { Badge, Banner, Button, Card, Field, Input, Textarea, cn, useToast } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";
import { can, useStaff } from "@/components/shell";

/* eslint-disable @typescript-eslint/no-explicit-any */
const KEYS = ["relevance", "knowledge", "specificity", "consistency", "structure", "communication", "delivery"];

/**
 * Counsellors score each answer independently (without seeing the AI score), then a run compares the current
 * evaluator with their scores (docs/spec/12 §8.5: MAE ≤ 10 overall, ≤ 15 per criterion).
 */
export default function Calibration() {
  const staff = useStaff();
  const toast = useToast();
  const [items, setItems] = React.useState<any[] | null>(null);
  const [runs, setRuns] = React.useState<any[]>([]);
  const [open, setOpen] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);
  const load = () => {
    admin<{ data: any[] }>("calibration/items").then((r) => setItems(r.data));
    admin<{ data: any[] }>("calibration/runs").then((r) => setRuns(r.data)).catch(() => undefined);
  };
  React.useEffect(load, []);
  const start = async () => {
    try { await admin("calibration/runs", { method: "POST", body: {} }); toast({ title: "Calibration run started" }); load(); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  if (!items) return <p className="text-muted">Loading…</p>;
  const scored = items.filter((i) => i.my_score).length;
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Calibration</h1><p className="text-sm text-muted">You've scored {scored} of {items.length} items. Score from the transcript alone, as you would in a real interview.</p></div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setAdding((a) => !a)}>Add a real answer</Button>
          {can(staff, "ai_config.manage") && <Button onClick={start}>Run calibration</Button>}
        </div>
      </div>
      {adding && <AddItem onDone={() => { setAdding(false); load(); }} />}
      {!!runs.length && (
        <section>
          <h2 className="mb-2 font-semibold">Runs</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-muted"><tr><th className="p-2">Started</th><th>Status</th><th>Model</th><th>MAE overall</th><th>Worst criterion</th><th>Red-flag recall</th><th>Length reward</th></tr></thead>
            <tbody className="divide-y divide-border">{runs.map((r) => {
              const m = r.metrics ?? {};
              const worst = m.mae_by_criterion ? Math.max(...Object.values(m.mae_by_criterion).filter((v) => v !== null) as number[]) : null;
              return (
                <tr key={r.public_id}>
                  <td className="p-2"><Link className="text-primary hover:underline" href={`/calibration/runs/${r.public_id}`}>{new Date(r.created_at).toLocaleString("en-GB")}</Link></td>
                  <td>{r.status}</td><td className="text-xs">{r.model} {r.prompt_version}</td>
                  <td className={cn(m.targets?.mae_overall?.met === false && "text-danger")}>{m.mae_overall ?? "—"}</td>
                  <td className={cn(m.targets?.mae_each_criterion?.met === false && "text-danger")}>{Number.isFinite(worst) ? worst : "—"}</td>
                  <td className={cn(m.targets?.red_flag_recall?.met === false && "text-danger")}>{m.red_flag_recall ?? "—"}</td>
                  <td className={cn(m.targets?.no_length_reward?.met === false && "text-danger")}>{m.padding_pairs ? `${m.padding_pairs.rewarded}/${m.padding_pairs.pairs}` : "—"}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </section>
      )}
      <section className="flex flex-col gap-2">
        {items.map((i) => (
          <Card key={i.public_id} className="p-4 text-sm">
            <button className="flex w-full items-center gap-2 text-left" onClick={() => setOpen(open === i.public_id ? null : i.public_id)}>
              <Badge tone={i.source === "golden_set" ? "ai" : "primary"} icon={false}>{i.source === "golden_set" ? "golden" : "counsellor"}</Badge>
              <span className="flex-1 font-medium">{i.question_text}</span>
              <span className="text-xs text-muted">{i.interview_type} · {i.study_level} · {i.score_count} score(s)</span>
              {i.my_score && <Badge tone="verified" icon={false}>scored</Badge>}
            </button>
            {open === i.public_id && <ScoreForm item={i} onSaved={load} />}
          </Card>
        ))}
      </section>
    </div>
  );
}

function ScoreForm({ item, onSaved }: { item: any; onSaved: () => void }) {
  const toast = useToast();
  const [c, setC] = React.useState<Record<string, string>>(() => Object.fromEntries(KEYS.map((k) => [k, String(item.my_score?.criteria?.[k] ?? "")])));
  const [overall, setOverall] = React.useState(String(item.my_score?.overall ?? ""));
  const [notes, setNotes] = React.useState(item.my_score?.notes ?? "");
  const save = async () => {
    try {
      await admin(`calibration/items/${item.public_id}/score`, { method: "POST", body: { criteria: Object.fromEntries(KEYS.map((k) => [k, Number(c[k])])), overall: Number(overall), notes } });
      toast({ title: "Score saved" }); onSaved();
    } catch (e) { toast({ title: (e as ApiError).message }); }
  };
  const complete = KEYS.every((k) => c[k] !== "") && overall !== "";
  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
      <p className="text-xs text-muted">Declared application: {item.profile_snapshot.course_name} at {item.profile_snapshot.university_name}; tuition £{(item.profile_snapshot.tuition_minor / 100).toLocaleString()}; sponsor {item.profile_snapshot.sponsor_relation ?? "—"}; career goal: {item.profile_snapshot.career_goal}</p>
      {!!item.earlier_answers.length && <p className="text-xs text-muted">Earlier answers: {item.earlier_answers.map((e: any) => `“${e.answer}”`).join(" ")}</p>}
      <p className="rounded-md bg-surface p-3">{item.answer_text}</p>
      <p className="text-xs text-muted">{Math.round(item.duration_ms / 1000)} s of {item.answer_seconds_limit} s</p>
      <div className="flex flex-wrap gap-2">
        {KEYS.map((k) => <Field key={k} id={`${item.public_id}-${k}`} label={k} className="w-28"><Input inputMode="numeric" value={c[k]} onChange={(e) => setC((x) => ({ ...x, [k]: e.target.value.replace(/\D/g, "").slice(0, 3) }))} /></Field>)}
        <Field id={`${item.public_id}-overall`} label="overall" className="w-28"><Input inputMode="numeric" value={overall} onChange={(e) => setOverall(e.target.value.replace(/\D/g, "").slice(0, 3))} /></Field>
      </div>
      <Field id={`${item.public_id}-notes`} label="Notes (red flags you'd raise, anything unusual)"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <Button size="sm" className="self-start" disabled={!complete} onClick={save}>Save my score</Button>
    </div>
  );
}

function AddItem({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = React.useState({ interview_type: "uk_pre_cas", study_level: "postgraduate", topic: "why_course", question_text: "", answer_text: "", duration: "60", university: "", course: "", tuition: "", sponsor: "", career: "" });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    try {
      await admin("calibration/items", { method: "POST", body: {
        interview_type: f.interview_type, study_level: f.study_level, topic: f.topic, question_text: f.question_text, answer_text: f.answer_text,
        duration_ms: Number(f.duration) * 1000, profile: { university_name: f.university, course_name: f.course, tuition_minor: Number(f.tuition) * 100, currency: "GBP", sponsor_relation: f.sponsor, career_goal: f.career, study_level: f.study_level },
      } });
      toast({ title: "Item added" }); onDone();
    } catch (e) { toast({ title: (e as ApiError).message }); }
  };
  return (
    <Card className="flex flex-col gap-3 p-5">
      <Banner tone="warning">Anonymise first: no names, phone numbers, passport or bank details. Paste the transcript of a real practice answer.</Banner>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="t" label="Interview"><select className="h-11 rounded-md border border-border bg-bg px-2" value={f.interview_type} onChange={(e) => set("interview_type", e.target.value)}><option value="uk_pre_cas">Pre-CAS</option><option value="uk_ukvi">UKVI</option></select></Field>
        <Field id="l" label="Level"><select className="h-11 rounded-md border border-border bg-bg px-2" value={f.study_level} onChange={(e) => set("study_level", e.target.value)}><option value="postgraduate">Postgraduate</option><option value="undergraduate">Undergraduate</option></select></Field>
        <Field id="tp" label="Topic code"><Input value={f.topic} onChange={(e) => set("topic", e.target.value)} /></Field>
      </div>
      <Field id="q" label="Question"><Input value={f.question_text} onChange={(e) => set("question_text", e.target.value)} /></Field>
      <Field id="a" label="Answer transcript"><Textarea rows={4} value={f.answer_text} onChange={(e) => set("answer_text", e.target.value)} /></Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="d" label="Answer length (s)"><Input inputMode="numeric" value={f.duration} onChange={(e) => set("duration", e.target.value)} /></Field>
        <Field id="u" label="University (declared)"><Input value={f.university} onChange={(e) => set("university", e.target.value)} /></Field>
        <Field id="c" label="Course (declared)"><Input value={f.course} onChange={(e) => set("course", e.target.value)} /></Field>
        <Field id="tu" label="Tuition £ (declared)"><Input inputMode="numeric" value={f.tuition} onChange={(e) => set("tuition", e.target.value)} /></Field>
        <Field id="s" label="Sponsor (declared)"><Input value={f.sponsor} onChange={(e) => set("sponsor", e.target.value)} /></Field>
        <Field id="cg" label="Career goal (declared)"><Input value={f.career} onChange={(e) => set("career", e.target.value)} /></Field>
      </div>
      <Button className="self-start" onClick={save} disabled={!f.question_text || !f.answer_text}>Add item</Button>
    </Card>
  );
}
