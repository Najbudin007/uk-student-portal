"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { Badge, Banner, Button, Card, Field, Input, NativeSelect, Switch, Textarea, useToast } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";
import { useStaff } from "@/components/shell";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Form = {
  name: string; interaction_style: "ai_recorded" | "ai_live" | "human_simulation"; platform: string; prep_seconds: number; answer_seconds: number;
  max_follow_ups: number; id_check: boolean; shuffle_after_intro: boolean; expected_minutes: number | null; intro: string; closing: string;
  presentation: { show_question_text: boolean; show_timer: boolean; acknowledgements: boolean }; interviewer: { name: string; role: string; tone: string };
  slots: { topic: string; question_count: number }[]; rubric: string; report_format: "full" | "summary"; guidance_summary: string;
  assumptions: { field: string; value: string; note: string }[]; change_note: string; interview_type: "uk_pre_cas" | "uk_ukvi";
};

const blank = (): Form => ({
  name: "", interaction_style: "ai_recorded", platform: "", prep_seconds: 30, answer_seconds: 120, max_follow_ups: 0, id_check: true,
  shuffle_after_intro: true, expected_minutes: 20, intro: "", closing: "Thank you, that is the end of the interview.",
  presentation: { show_question_text: true, show_timer: true, acknowledgements: false }, interviewer: { name: "Recorded questions", role: "Pre-recorded", tone: "" },
  slots: [{ topic: "why_university", question_count: 1 }], rubric: "", report_format: "full", guidance_summary: "", assumptions: [], change_note: "", interview_type: "uk_pre_cas",
});

const fromPattern = (p: any): Form => ({
  name: p.name, interaction_style: p.interaction_style, platform: p.platform ?? "", prep_seconds: p.prep_seconds, answer_seconds: p.answer_seconds,
  max_follow_ups: p.max_follow_ups, id_check: p.id_check, shuffle_after_intro: p.shuffle_after_intro, expected_minutes: p.expected_minutes,
  intro: p.stages.find((s: any) => s.type === "intro")?.text ?? "", closing: p.stages.find((s: any) => s.type === "closing")?.text ?? "",
  presentation: { show_question_text: true, show_timer: true, acknowledgements: false, ...p.presentation },
  interviewer: { name: "", role: "", tone: "", ...p.interviewer }, slots: p.slots.map((s: any) => ({ topic: s.topic, question_count: s.question_count })),
  rubric: p.rubric ?? "", report_format: p.report_format, guidance_summary: p.guidance_summary ?? "",
  assumptions: (p.assumptions ?? []).map((a: any) => ({ note: "", ...a })), change_note: "", interview_type: p.interview_type,
});

/** Create or edit one version of a university's interview pattern; review actions on the right. */
export default function PatternEditor() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const staff = useStaff();
  const isNew = id === "new";
  const [p, setP] = React.useState<any>(null);
  const [f, setF] = React.useState<Form>(blank);
  const [topics, setTopics] = React.useState<{ code: string; label: string }[]>([]);
  const [rubrics, setRubrics] = React.useState<any[]>([]);
  const [sources, setSources] = React.useState<any[]>([]);
  const [addSource, setAddSource] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    admin<{ data: any[]; rubrics: any[] }>("content/topics").then((r) => { setTopics(r.data); setRubrics(r.rubrics); });
    admin<{ data: any[] }>("content/sources").then((r) => setSources(r.data));
    if (!isNew) admin<{ data: any }>(`patterns/${id}`).then((r) => { setP(r.data); setF(fromPattern(r.data)); });
  }, [id, isNew]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const body = () => ({
    name: f.name, interaction_style: f.interaction_style, platform: f.platform || null, prep_seconds: Number(f.prep_seconds), answer_seconds: Number(f.answer_seconds),
    max_follow_ups: Number(f.max_follow_ups), id_check: f.id_check, shuffle_after_intro: f.shuffle_after_intro, expected_minutes: f.expected_minutes ? Number(f.expected_minutes) : null,
    stages: [...(f.id_check ? [{ type: "id_check" }] : []), { type: "intro", text: f.intro || null }, { type: "questions" }, { type: "closing", text: f.closing || null }],
    presentation: f.presentation, interviewer: f.interviewer, slots: f.slots, rubric: f.rubric || null, report_format: f.report_format,
    guidance_summary: f.guidance_summary || null, assumptions: f.assumptions.filter((a) => a.field && a.value), change_note: f.change_note || null,
  });
  const act = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try { const r = await fn(); if (r?.data) { setP(r.data); setF(fromPattern(r.data)); if (r.data.id !== id) router.replace(`/patterns/${r.data.id}`); } toast({ title: ok }); }
    catch (e) { toast({ title: (e as ApiError).message }); } finally { setBusy(false); }
  };
  const save = () => act(() => isNew
    ? admin("patterns", { method: "POST", body: { ...body(), university_id: sp.get("university"), interview_type: f.interview_type } })
    : admin(`patterns/${id}`, { method: "PUT", body: body() }), p && p.status !== "draft" ? "Saved as a new draft version" : "Saved");

  if (!isNew && !p) return <p className="text-muted">Loading…</p>;
  const editable = isNew || p.status === "draft";
  return (
    <div className="grid max-w-7xl gap-6 xl:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{isNew ? "New pattern" : `${p.university?.name} · v${p.version}`}</h1>
        {!editable && <Banner tone="info">This version is {p.status.replace("_", " ")}. Saving creates the next draft version; students keep using the published one until a new version is approved.</Banner>}
        <Card className="grid gap-3 p-5 sm:grid-cols-2">
          <Field id="name" label="Name shown to students" className="sm:col-span-2"><Input value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
          {isNew && <Field id="type" label="Interview"><NativeSelect value={f.interview_type} onChange={(e) => set("interview_type", e.target.value as Form["interview_type"])}><option value="uk_pre_cas">Pre-CAS (university)</option><option value="uk_ukvi">UKVI (Home Office)</option></NativeSelect></Field>}
          <Field id="style" label="Interaction style"><NativeSelect value={f.interaction_style} onChange={(e) => set("interaction_style", e.target.value as Form["interaction_style"])}>
            <option value="ai_recorded">Recorded, one-way (CAS Shield style)</option><option value="ai_live">Live AI interviewer with follow-ups</option><option value="human_simulation">Human-style interview (simulated)</option>
          </NativeSelect></Field>
          <Field id="platform" label="Platform (as the source says)"><Input value={f.platform} placeholder="e.g. enroly_cas_shield, microsoft_teams" onChange={(e) => set("platform", e.target.value)} /></Field>
          <Field id="prep" label="Think time (s)"><Input inputMode="numeric" value={f.prep_seconds} onChange={(e) => set("prep_seconds", Number(e.target.value.replace(/\D/g, "")))} /></Field>
          <Field id="ans" label="Answer limit (s)"><Input inputMode="numeric" value={f.answer_seconds} onChange={(e) => set("answer_seconds", Number(e.target.value.replace(/\D/g, "")))} /></Field>
          <Field id="fu" label="Follow-ups (live styles)"><Input inputMode="numeric" value={f.max_follow_ups} disabled={f.interaction_style === "ai_recorded"} onChange={(e) => set("max_follow_ups", Number(e.target.value.replace(/\D/g, "")))} /></Field>
          <Field id="min" label="Expected minutes"><Input inputMode="numeric" value={f.expected_minutes ?? ""} onChange={(e) => set("expected_minutes", Number(e.target.value.replace(/\D/g, "")) || null)} /></Field>
          <label className="flex items-center gap-2 text-sm"><Switch checked={f.id_check} onCheckedChange={(v) => set("id_check", v)} />ID check stage</label>
          <label className="flex items-center gap-2 text-sm"><Switch checked={f.shuffle_after_intro} onCheckedChange={(v) => set("shuffle_after_intro", v)} />Shuffle questions after the first</label>
        </Card>
        <Card className="grid gap-3 p-5">
          <p className="font-semibold">Stages and presentation</p>
          <Field id="intro" label="Intro (spoken before the first question; empty = none)"><Textarea rows={2} value={f.intro} onChange={(e) => set("intro", e.target.value)} /></Field>
          <Field id="closing" label="Closing (spoken at the end)"><Textarea rows={2} value={f.closing} onChange={(e) => set("closing", e.target.value)} /></Field>
          <div className="flex flex-wrap gap-5 text-sm">
            {(["show_question_text", "show_timer", "acknowledgements"] as const).map((k) => (
              <label key={k} className="flex items-center gap-2"><Switch checked={f.presentation[k]} onCheckedChange={(v) => set("presentation", { ...f.presentation, [k]: v })} />{k.replace(/_/g, " ")}</label>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="iname" label="Interviewer name"><Input value={f.interviewer.name} onChange={(e) => set("interviewer", { ...f.interviewer, name: e.target.value })} /></Field>
            <Field id="irole" label="Role"><Input value={f.interviewer.role} onChange={(e) => set("interviewer", { ...f.interviewer, role: e.target.value })} /></Field>
            <Field id="itone" label="Tone (guides follow-ups)"><Input value={f.interviewer.tone} onChange={(e) => set("interviewer", { ...f.interviewer, tone: e.target.value })} /></Field>
          </div>
        </Card>
        <Card className="flex flex-col gap-3 p-5">
          <p className="font-semibold">Question categories (from the approved bank; the university's own questions are preferred)</p>
          {f.slots.map((s, i) => (
            <div key={i} className="flex items-end gap-2">
              <Field id={`t${i}`} label={i === 0 ? "Topic" : ""} className="flex-1"><NativeSelect value={s.topic} onChange={(e) => set("slots", f.slots.map((x, j) => (j === i ? { ...x, topic: e.target.value } : x)))}>
                {topics.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
              </NativeSelect></Field>
              <Field id={`c${i}`} label={i === 0 ? "Questions" : ""} className="w-28"><Input inputMode="numeric" value={s.question_count} onChange={(e) => set("slots", f.slots.map((x, j) => (j === i ? { ...x, question_count: Number(e.target.value.replace(/\D/g, "")) || 1 } : x)))} /></Field>
              <Button size="icon" variant="ghost" aria-label="Remove topic" onClick={() => set("slots", f.slots.filter((_, j) => j !== i))}><Trash2 /></Button>
            </div>
          ))}
          <Button size="sm" variant="secondary" className="self-start" onClick={() => set("slots", [...f.slots, { topic: topics[0]?.code ?? "why_uk", question_count: 1 }])}><Plus /> Add topic</Button>
        </Card>
        <Card className="grid gap-3 p-5 sm:grid-cols-2">
          <Field id="rubric" label="Scoring rubric"><NativeSelect value={f.rubric} onChange={(e) => set("rubric", e.target.value)}>
            <option value="">Active default</option>{rubrics.map((r) => <option key={`${r.code}:${r.version}`} value={`${r.code}:${r.version}`}>{r.code} v{r.version}{r.is_active ? " (active)" : ""}</option>)}
          </NativeSelect></Field>
          <Field id="report" label="Report format"><NativeSelect value={f.report_format} onChange={(e) => set("report_format", e.target.value as Form["report_format"])}><option value="full">Full report</option><option value="summary">Summary</option></NativeSelect></Field>
          <Field id="guide" label="What the sources say (shown to students)" className="sm:col-span-2"><Textarea rows={4} value={f.guidance_summary} onChange={(e) => set("guidance_summary", e.target.value)} /></Field>
        </Card>
        <Card className="flex flex-col gap-2 p-5">
          <p className="font-semibold">Assumptions (settings no source states — confirm with counsellors)</p>
          {f.assumptions.map((a, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]">
              <Input value={a.field} placeholder="field" onChange={(e) => set("assumptions", f.assumptions.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)))} />
              <Input value={a.value} placeholder="value" onChange={(e) => set("assumptions", f.assumptions.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
              <Input value={a.note} placeholder="note" onChange={(e) => set("assumptions", f.assumptions.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} />
              <Button size="icon" variant="ghost" aria-label="Remove" onClick={() => set("assumptions", f.assumptions.filter((_, j) => j !== i))}><Trash2 /></Button>
            </div>
          ))}
          <Button size="sm" variant="secondary" className="self-start" onClick={() => set("assumptions", [...f.assumptions, { field: "", value: "", note: "" }])}><Plus /> Add assumption</Button>
        </Card>
        <div className="flex flex-wrap items-end gap-2">
          {!isNew && <Field id="note" label="Change note" className="flex-1"><Input value={f.change_note} onChange={(e) => set("change_note", e.target.value)} /></Field>}
          <Button loading={busy} disabled={!f.name || !f.slots.length} onClick={save}>{isNew ? "Create draft" : editable ? "Save draft" : "Save as new version"}</Button>
        </div>
      </div>

      {!isNew && (
        <aside className="flex flex-col gap-4">
          <Card className="flex flex-col gap-2 p-4 text-sm">
            <div className="flex gap-2"><Badge tone="neutral" icon={false}>{p.status.replace("_", " ")}</Badge><Badge tone={p.verification_status === "verified" ? "verified" : "unknown"} icon={false}>{p.verification_status}</Badge></div>
            <p className="text-muted">Submitted {p.submitted_by ?? "—"} · Verified {p.verified_by ?? "—"} · Approved {p.approved_by ?? "—"}</p>
            {p.status === "draft" && <Button size="sm" onClick={() => act(() => admin(`patterns/${id}/submit`, { method: "POST" }), "Submitted for review")}>Submit for review</Button>}
            {p.status === "in_review" && p.verification_status !== "verified" && (
              <Button size="sm" onClick={() => { const note = window.prompt("What did you check against the sources?"); if (note && note.length >= 5) void act(() => admin(`patterns/${id}/verify`, { method: "POST", body: { note } }), "Verified"); }}>Verify against sources</Button>
            )}
            {p.status === "in_review" && p.verification_status === "verified" && (
              <Button size="sm" disabled={p.submitted_by === `${staff?.first_name} ${staff?.last_name}`} onClick={() => act(() => admin(`patterns/${id}/approve`, { method: "POST", body: {} }), "Approved and published")}>Approve and publish</Button>
            )}
            {p.status !== "archived" && <Button size="sm" variant="ghost" onClick={() => { if (window.confirm("Archive this version? Students will no longer see it.")) void act(() => admin(`patterns/${id}/archive`, { method: "POST" }), "Archived"); }}>Archive</Button>}
          </Card>
          <Card className="flex flex-col gap-2 p-4 text-sm">
            <p className="font-semibold">Sources</p>
            {p.sources.map((s: any) => (
              <div key={s.public_id} className="border-t border-border pt-2">
                <p className="font-medium">{s.title} <Badge tone={s.verification_status === "verified" ? "verified" : "unknown"} icon={false}>{s.verification_status}</Badge></p>
                <p className="text-xs text-muted">{s.source_type.replace(/_/g, " ")} · supports: {s.supports ?? "—"}</p>
                {s.source_url && <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary underline">open source<ExternalLink className="size-3" /></a>}
                {s.notes && <p className="text-xs text-warning">{s.notes}</p>}
              </div>
            ))}
            {p.status === "draft" && (
              <div className="flex gap-2 border-t border-border pt-2">
                <NativeSelect value={addSource} onChange={(e) => setAddSource(e.target.value)}><option value="">Link a source…</option>{sources.map((s) => <option key={s.public_id} value={s.public_id}>{s.title}</option>)}</NativeSelect>
                <Button size="sm" disabled={!addSource} onClick={() => act(() => admin(`patterns/${id}/sources`, { method: "POST", body: { source_id: addSource } }), "Source linked")}>Link</Button>
              </div>
            )}
            <Link href="/content" className="text-xs text-primary underline">Verify or add sources (incl. counsellor input) in Question bank</Link>
          </Card>
          <Card className="flex flex-col gap-1 p-4 text-sm">
            <p className="font-semibold">Versions</p>
            {p.versions.map((v: any) => <Link key={v.public_id} href={`/patterns/${v.public_id}`} className={v.public_id === id ? "font-medium" : "text-primary hover:underline"}>v{v.version} · {v.status.replace("_", " ")}</Link>)}
          </Card>
        </aside>
      )}
    </div>
  );
}
