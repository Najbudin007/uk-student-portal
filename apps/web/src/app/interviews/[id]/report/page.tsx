"use client";
import * as React from "react";
import { INDEPENDENCE } from "@/lib/legal";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, ExternalLink, FileVideo, ListChecks, RotateCcw, ShieldAlert, Trash2, TrendingUp, Clock, MessageSquareText } from "lucide-react";
import { AIGuidanceCard, Banner, Button, Card, Dialog, DialogContent, DisclaimerNote, cn, useToast } from "@repo/ui";
import { FlagGate, SignInGate } from "@/components/domain";
import { EngineBadge, ReadinessPill, mmss, scoreTone } from "@/components/interview/ui";
import { CATEGORY_LABEL, FACTS } from "@/lib/interview/destinations/gb";
import { READINESS_COPY, interviewType, localEvaluate, words } from "@/lib/interview/engine";
import { demoSession } from "@/lib/interview/demo";
import { deleteRecordings, deleteSession, getRecording, getSession, saveSession } from "@/lib/interview/storage";
import type { StoredSession } from "@/lib/interview/types";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  const page = <FlagGate flag="phase3.interview" title="AI mock interview"><Report /></FlagGate>;
  // The sample report is public; a student's own reports need sign-in.
  return id === "demo" ? page : <SignInGate reason="see your interview report">{page}</SignInGate>;
}

function Report() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const [s, setS] = React.useState<StoredSession | null | undefined>(undefined);
  const [confirm, setConfirm] = React.useState(false);

  React.useEffect(() => {
    if (id === "demo") {
      const { config, exchanges } = demoSession();
      setS({ config, exchanges, report: localEvaluate(config, exchanges, 1), status: "completed", ended_at: config.started_at });
      return;
    }
    setS(getSession(id));
  }, [id]);

  if (s === undefined) return <div className="container-page py-20" />;
  if (!s || !s.report) {
    return (
      <div className="container-page flex flex-col items-center gap-4 py-20 text-center">
        <h1 className="text-2xl font-semibold">Report not found</h1>
        <p className="text-muted">It may have been deleted, or it was saved in a different browser.</p>
        <Button asChild><Link href="/interviews">Back to my reports</Link></Button>
      </div>
    );
  }
  const { config, exchanges, report: r } = s;
  const t = interviewType(config.type);
  const p = config.profile;
  const demo = id === "demo";
  const copy = READINESS_COPY[r.readiness];
  const high = r.red_flags.filter((f) => f.severity === "high");

  return (
    <div className="container-page flex max-w-5xl flex-col gap-8 py-6 sm:py-10">
      {demo && <Banner tone="info" title="Sample report">This is an example built from a scripted Pre-CAS interview with deliberate mistakes, so you can see what the feedback looks like.</Banner>}

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{t.name} · {new Date(s.ended_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}{s.status === "ended_early" && " · ended early"}</p>
          <h1 className="text-2xl font-semibold sm:text-3xl">Interview report</h1>
          <p className="text-muted">{p.course} · {p.university}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EngineBadge engine={r.engine} model={r.model} />
          <Button asChild><Link href={`/interviews/new?type=${config.type}`}><RotateCcw /> Retake</Link></Button>
        </div>
      </header>

      {/* Verdict */}
      <Card className="grid gap-6 overflow-hidden p-0 md:grid-cols-[280px_1fr]">
        <div className={cn("flex flex-col items-center justify-center gap-3 p-6 text-center",
          copy.tone === "success" ? "bg-success-soft" : copy.tone === "warning" ? "bg-warning-soft" : "bg-danger-soft")}>
          <BigScore value={r.overall} tone={copy.tone} />
          <ReadinessPill readiness={r.readiness} className="text-sm" />
          <p className="text-xs text-muted">Practice score out of 100</p>
        </div>
        <div className="flex flex-col gap-4 p-6 md:pl-0">
          <div>
            <p className="text-lg font-semibold">{copy.label}</p>
            <p className="text-muted">{copy.sub}</p>
          </div>
          <p>{r.summary}</p>
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Mini label="Answered" value={`${r.delivery.answered}/${r.delivery.total}`} />
            <Mini label="Red flags" value={String(r.red_flags.length)} danger={high.length > 0} />
            <Mini label="Avg. answer" value={`${r.delivery.avg_answer_seconds}s · ${r.delivery.avg_words}w`} />
            <Mini label="Left window" value={String(r.delivery.left_window)} danger={r.delivery.left_window > 0} />
          </div>
        </div>
      </Card>

      {/* Criteria */}
      <section>
        <h2 className="mb-3 text-lg font-semibold">How an assessor would see you</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {r.criteria.map((c) => (
            <Card key={c.key} className="flex flex-col gap-2 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{c.label} <span className="text-xs text-muted">· {Math.round(c.weight * 100)}%</span></span>
                <span className={cn("text-lg font-semibold tabular-nums", scoreTone(c.score))}>{c.score}</span>
              </div>
              <div className="relative h-2 rounded-full bg-surface-2">
                <div className={cn("h-full rounded-full", c.score >= 75 ? "bg-success" : c.score >= 55 ? "bg-warning" : "bg-danger")} style={{ width: `${c.score}%` }} />
                <div className="absolute -top-1 h-4 w-0.5 bg-text/60" style={{ left: "70%" }} title="What a real assessor expects" aria-hidden />
              </div>
              <p className="text-sm text-muted">{c.comment}</p>
            </Card>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">The marker at 70 shows the level that would usually satisfy a real assessor.</p>
      </section>

      {/* Red flags */}
      {r.red_flags.length > 0 && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><ShieldAlert className="size-5 text-danger" />Red flags to fix first</h2>
          <ul className="flex flex-col gap-2">
            {r.red_flags.map((f, i) => (
              <li key={i} className={cn("flex items-start gap-3 rounded-[12px] border p-4", f.severity === "high" ? "border-danger/30 bg-danger-soft" : "border-warning/30 bg-warning-soft")}>
                <AlertTriangle className={cn("mt-0.5 size-5 shrink-0", f.severity === "high" ? "text-danger" : "text-warning")} />
                <div className="flex-1">
                  <p className="text-sm font-medium">{f.text}</p>
                  <p className="text-xs text-muted">{f.severity === "high" ? "Serious: a common reason for a fail or resit" : "Would make an assessor probe further"} · {CATEGORY_LABEL[exchanges[f.exchange_index]?.category ?? "intro"]}</p>
                </div>
                <a href={`#q-${f.exchange_index}`} className="shrink-0 text-sm font-medium text-primary hover:underline">See answer</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5 text-sm"><p className="mb-2 flex items-center gap-2 font-semibold text-success"><CheckCircle2 className="size-4" />What went well</p><ul className="flex list-disc flex-col gap-1.5 pl-5">{r.strengths.length ? r.strengths.map((x) => <li key={x}>{x}</li>) : <li className="text-muted">Strengths will show here as your answers improve.</li>}</ul></Card>
        <Card className="p-5 text-sm"><p className="mb-2 flex items-center gap-2 font-semibold text-warning"><TrendingUp className="size-4" />What to improve</p><ul className="flex list-disc flex-col gap-1.5 pl-5">{r.improvements.map((x) => <li key={x}>{x}</li>)}</ul></Card>
      </div>

      {/* Question review */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><MessageSquareText className="size-5 text-primary" />Question by question</h2>
        <div className="flex flex-col gap-3">
          {exchanges.map((e) => {
            const fb = r.per_question.find((q) => q.exchange_index === e.index);
            const flags = r.red_flags.filter((f) => f.exchange_index === e.index);
            return (
              <details key={e.index} id={`q-${e.index}`} className="group scroll-mt-24 rounded-[14px] border border-border bg-bg open:shadow-sm" open={flags.length > 0 && !demo ? true : undefined}>
                <summary className="flex cursor-pointer list-none items-start gap-3 p-4">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums", fb ? (fb.score >= 72 ? "bg-success-soft text-success" : fb.score >= 50 ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger") : "bg-surface-2")}>{fb?.score ?? "–"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-muted">{e.is_follow_up ? "Follow-up · " : ""}{CATEGORY_LABEL[e.category]}{flags.length > 0 && <span className="ml-2 text-danger">· {flags.length} flag{flags.length > 1 ? "s" : ""}</span>}</span>
                    <span className="block font-medium">{e.question}</span>
                  </span>
                  <span className="mt-1 text-xs text-muted group-open:hidden">Show</span>
                </summary>
                <div className="flex flex-col gap-4 border-t border-border p-4">
                  <div className="grid gap-4 md:grid-cols-[1fr_240px]">
                    <div>
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Your answer</p>
                      <p className="text-sm leading-relaxed">{e.answer.trim() || <span className="text-muted">No answer given.</span>}</p>
                      <p className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted"><span className="inline-flex items-center gap-1"><Clock className="size-3" />{mmss(e.answer_ms / 1000)}</span><span>{words(e.answer)} words</span>{e.timed_out && <span className="text-warning">Cut off at the time limit</span>}</p>
                    </div>
                    {e.has_recording && <Replay sessionId={config.id} index={e.index} />}
                  </div>
                  {fb && <p className="text-sm"><b>Feedback: </b>{fb.feedback}</p>}
                  {fb?.better_answer && <AIGuidanceCard title="A stronger answer">{fb.better_answer}</AIGuidanceCard>}
                </div>
              </details>
            );
          })}
        </div>
      </section>

      {/* Delivery */}
      <section>
        <h2 className="mb-3 text-lg font-semibold">Delivery</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Mini label="Speaking pace" value={r.delivery.words_per_minute ? `${r.delivery.words_per_minute} wpm` : "—"} hint="130–160 is natural" />
          <Mini label="Filler words" value={`${r.delivery.filler_per_100}/100`} danger={r.delivery.filler_per_100 > 4} />
          <Mini label="Very short answers" value={String(r.delivery.very_short)} danger={r.delivery.very_short > 1} />
          <Mini label="Cut off by timer" value={String(r.delivery.timed_out)} danger={r.delivery.timed_out > 0} />
          <Mini label="Average length" value={`${r.delivery.avg_words} words`} hint="60–150 is a good range" />
          <Mini label="Mode" value={config.answer_mode === "voice" ? "Spoken" : "Typed"} />
        </div>
      </section>

      {/* Prep plan */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><ListChecks className="size-5 text-primary" />Your prep plan</h2>
        <ol className="flex flex-col gap-2">
          {r.prep_plan.map((x, i) => <li key={i} className="flex gap-3 rounded-[12px] border border-border p-4 text-sm"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-fg">{i + 1}</span>{x}</li>)}
        </ol>
      </section>

      {/* Facts used */}
      <section>
        <h2 className="mb-1 text-lg font-semibold">Official facts used in this assessment</h2>
        <p className="mb-3 text-sm text-muted">Verified requirements, as opposed to AI estimates. Always check the source before your interview.</p>
        <ul className="grid gap-2 md:grid-cols-2">
          {FACTS.map((f) => (
            <li key={f.key} className="rounded-[12px] border border-border p-3 text-sm">
              <p className="font-medium">{f.label}</p>
              <p className="text-muted">{f.value}</p>
              <p className="mt-1 flex items-center gap-2 text-xs text-muted">Last verified {new Date(f.verified_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · <a href={f.source_url} target="_blank" rel="noopener" className="inline-flex items-center gap-0.5 text-primary hover:underline">GOV.UK <ExternalLink className="size-3" /></a></p>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button asChild size="lg"><Link href={`/interviews/new?type=${config.type}`}><RotateCcw /> Retake this interview</Link></Button>
        {!demo && exchanges.some((e) => e.has_recording) && (
          <Button variant="secondary" onClick={async () => { await deleteRecordings(config.id); const next = { ...s, exchanges: exchanges.map((e) => ({ ...e, has_recording: false })) }; saveSession(next); setS(next); toast({ title: "Recordings deleted" }); }}><FileVideo /> Delete recordings</Button>
        )}
        {!demo && <Button variant="ghost" className="text-danger" onClick={() => setConfirm(true)}><Trash2 /> Delete report</Button>}
      </div>
      <DisclaimerNote>This is AI practice feedback to help you prepare. It does not predict the result of a real university, Pre-CAS or UKVI interview, and it is not an admission or visa decision. {INDEPENDENCE}</DisclaimerNote>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent title="Delete this report?" description="The report, transcript and any recordings are removed from this device. This can't be undone.">
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button variant="destructive" className="flex-1" onClick={async () => { await deleteSession(config.id); router.push("/interviews"); }}>Delete</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BigScore({ value, tone }: { value: number; tone: "success" | "warning" | "danger" }) {
  const size = 148, stroke = 12, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const color = { success: "var(--success)", warning: "var(--warning)", danger: "var(--danger)" }[tone];
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={`Score ${value} out of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--border)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (value / 100) * c} className="transition-[stroke-dashoffset] duration-700" />
      </svg>
      <span className="absolute text-5xl font-semibold tabular-nums">{value}</span>
    </div>
  );
}

function Mini({ label, value, danger, hint }: { label: string; value: string; danger?: boolean; hint?: string }) {
  return (
    <div className="rounded-[12px] border border-border bg-bg p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={cn("font-semibold tabular-nums", danger && "text-danger")}>{value}</p>
      {hint && <p className="text-[11px] text-muted">{hint}</p>}
    </div>
  );
}

function Replay({ sessionId, index }: { sessionId: string; index: number }) {
  const [url, setUrl] = React.useState<string | null>(null);
  const [missing, setMissing] = React.useState(false);
  React.useEffect(() => {
    let u: string | null = null;
    getRecording(sessionId, index).then((b) => { if (b) { u = URL.createObjectURL(b); setUrl(u); } else setMissing(true); });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [sessionId, index]);
  if (missing) return <p className="text-xs text-muted">Recording not available on this device.</p>;
  if (!url) return <div className="aspect-video animate-pulse rounded-[10px] bg-surface-2" />;
  return <video src={url} controls playsInline className="aspect-video w-full rounded-[10px] bg-black" aria-label="Replay your answer" />;
}
