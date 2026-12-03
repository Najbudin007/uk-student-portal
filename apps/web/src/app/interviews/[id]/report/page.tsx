"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle, BadgeCheck, CheckCircle2, ChevronDown, FileText, Flag, Info, Mic, Play, Quote, RotateCcw, ShieldAlert, Sparkles, Trash2, Wallet,
} from "lucide-react";
import { Banner, Button, Card, DisclaimerNote, cn, useToast, Skeleton, ShimmerText, LoadingRegion, AIBadge, Mark, PageHeader } from "@repo/ui";
import { SignInGate } from "@/components/domain";
import { ReadinessPill, daysLeft, formatDate, scoreTone, ReadyBar, READY_LINE } from "@/components/interview/ui";
import { ApiError } from "@/lib/api";
import {
  deleteRecording, deleteRecordings, deleteSession, flagSession, flagTranscript, getReport, recordingUrl, retryEvaluation,
} from "@/lib/interview/client";
import { READINESS, TYPE_NAME, type Report, type ReportQuestion } from "@/lib/interview/types";
import { INDEPENDENCE } from "@/lib/legal";

export default function Page() {
  return <SignInGate reason="see your report"><ReportView /></SignInGate>;
}

const RUNNING = ["queued", "transcribing", "evaluating"];

function ReportView() {
  const { id } = useParams<{ id: string }>();
  const [r, setR] = React.useState<Report | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const load = React.useCallback(() => getReport(id).then(setR).catch((e: ApiError) => setErr(e.message)), [id]);

  React.useEffect(() => { void load(); }, [load]);
  React.useEffect(() => {
    if (!r || !RUNNING.includes(r.pipeline.state)) return;
    const t = setTimeout(load, 3000);
    return () => clearTimeout(t);
  }, [r, load]);

  if (err) return <div className="container-page max-w-3xl py-10"><Banner tone="danger">{err}</Banner></div>;
  if (!r) return <div className="container-page max-w-4xl py-6 sm:py-10"><LoadingRegion label="Loading your report"><div className="flex flex-col gap-6"><Skeleton className="h-4 w-40" /><Skeleton className="h-10 w-80 max-w-full" /><Skeleton className="h-48 w-full rounded-[24px]" /><div className="flex flex-col gap-3 rounded-[16px] border border-border p-5">{[0, 1, 2, 3].map((i) => <div key={i} className="flex flex-col gap-2"><div className="flex justify-between"><Skeleton className="h-4 w-48" /><Skeleton className="h-4 w-8" /></div><Skeleton className="h-1.5 w-full rounded-full" /></div>)}</div></div></LoadingRegion></div>;

  return (
    <div className="container-page flex max-w-4xl flex-col gap-8 py-6 sm:py-10">
      <PageHeader title="Interview report" lead={`${r.application.course} · ${r.application.university}`}
        meta={<>{TYPE_NAME[r.interview.type]} · {r.interview.template}{r.interview.pattern_version ? ` (v${r.interview.pattern_version})` : ""} · {formatDate(r.ended_at)} · {r.interview.mode === "practice" ? "Practice mode" : "Real conditions"}</>} />
      <Banner tone="info" title="Practice assessment — not an official university or UKVI result">
        This report shows how prepared you sound in practice. It does not predict or guarantee the result of a real interview, a CAS or a visa.
      </Banner>

      {r.evaluation ? <Results r={r} reload={load} /> : <Pipeline r={r} reload={load} />}

      <p className="text-xs text-muted">{INDEPENDENCE}</p>
    </div>
  );
}

function Pipeline({ r, reload }: { r: Report; reload: () => void }) {
  const toast = useToast();
  const p = r.pipeline;
  if (p.state === "failed") {
    return (
      <Banner tone="danger" title="We couldn't finish evaluating this interview"
        action={<Button size="sm" onClick={async () => { await retryEvaluation(r.session_id).catch(() => null); toast({ title: "We'll try again now." }); reload(); }}><RotateCcw /> Try again</Button>}>
        Something went wrong on our side, so your credit has been refunded automatically. Your answers are saved; you can try the evaluation again.
      </Banner>
    );
  }
  const steps = [
    { label: "Transcribing your answers", done: p.transcribed, active: p.state === "transcribing" || p.state === "queued" },
    { label: "Assessing each answer against the rubric", done: p.evaluated, active: p.state === "evaluating" },
  ];
  return (
    <Card className="flex flex-col gap-4 p-6" role="status">
      <p className="text-lg"><ShimmerText>Preparing your report</ShimmerText></p>
      <p className="text-sm text-muted">This usually takes about a minute. You can leave this page; the report will be in My interviews.</p>
      <ol className="flex flex-col gap-3">
        {steps.map((s) => (
          <li key={s.label} className="flex items-center gap-3 text-sm">
            {s.done >= p.answers ? <CheckCircle2 className="size-5 text-success" /> : <span className={cn("size-5 rounded-full border-2", s.active ? "border-primary" : "border-border")} />}
            <span className="flex-1">{s.label}</span>
            <span className="tabular-nums text-muted">{s.done} / {p.answers}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Results({ r, reload }: { r: Report; reload: () => void }) {
  const e = r.evaluation!;
  const band = READINESS[e.readiness];
  return (
    <>
      <section className="grid gap-6 rounded-[24px] border border-border bg-surface p-6 sm:grid-cols-[auto_1fr] sm:gap-10 sm:p-8">
        <div className="flex flex-col gap-3 sm:min-w-52">
          <p className="flex items-baseline gap-2">
            <span className={cn("font-display text-7xl font-semibold leading-none tracking-tight tabular-nums", scoreTone(e.overall_score))}>{e.overall_score}</span>
            <span className="text-sm text-muted">/ 100</span>
          </p>
          <ReadyBar value={e.overall_score} />
          <p className="text-xs text-muted">Practice score. The line marks {READY_LINE}, interview-ready</p>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2"><ReadinessPill readiness={e.readiness} className="text-sm" /><AIBadge>AI estimate</AIBadge></div>
          <p className="text-lg">{band.body}</p>
          {e.summary && <p className="text-muted">{e.summary}</p>}
          {e.reviewed_by_team && <p className="flex items-center gap-1.5 text-sm font-medium text-success"><BadgeCheck className="size-4" />Reviewed by our team{e.review_comment ? `: ${e.review_comment}` : ""}</p>}
        </div>
      </section>

      {r.is_demo ? <DemoSummary e={e} /> : <FullResults r={r} reload={reload} />}

      <section className="flex flex-wrap gap-2">
        <Button asChild><Link href="/interviews/new">Practise again</Link></Button>
        {!r.is_demo && <FlagButton id={r.session_id} flagged={!!r.flagged_for_review_at} />}
        <DeleteButtons r={r} />
      </section>
      <DisclaimerNote>
        Scored by {e.model ?? "our evaluator"} ({e.prompt_version}) against rubric {e.rubric.code} v{e.rubric.version}; transcribed by {e.transcription.provider ?? "—"} {e.transcription.model ?? ""}.
        Every score is computed from the rubric weights, and each criterion quotes your own words as evidence. <Link className="underline" href="/how-we-evaluate">How we evaluate</Link>
      </DisclaimerNote>
    </>
  );
}

function DemoSummary({ e }: { e: NonNullable<Report["evaluation"]> }) {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <ListCard title="What went well" icon={CheckCircle2} tone="text-success" items={e.strengths} />
        <ListCard title="What to work on" icon={AlertTriangle} tone="text-warning" items={e.improvements} />
      </div>
      <Card className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="font-semibold">Get the full report on your next interview</p>
          <p className="text-sm text-muted">Scores for every criterion with quotes from your answers, red flags, what a strong answer would cover for each question, your transcripts and recordings, and a prep plan.</p>
        </div>
        <Button asChild><Link href="/credits"><Wallet /> Buy an interview credit</Link></Button>
      </Card>
    </>
  );
}

function FullResults({ r, reload }: { r: Report; reload: () => void }) {
  const e = r.evaluation!;
  return (
    <>
      {e.needs_review && (
        <Banner tone="warning" title="Our team will double-check this report">
          Some answers were hard to transcribe or assess with confidence, so a person will review them. If anything changes, this report will say "Reviewed by our team".
        </Banner>
      )}
      {r.tab_leave_count > 0 && <Banner tone="warning">You left the interview window {r.tab_leave_count} time{r.tab_leave_count > 1 ? "s" : ""} while answering. Real platforms may flag this.</Banner>}

      <section>
        <h2 className="mb-3 text-xl font-semibold">Scores by criterion</h2>
        <Card className="divide-y divide-border">
          {(e.criteria ?? []).map((c) => (
            <div key={c.key} className="flex flex-col gap-1 p-4">
              <div className="flex items-center gap-3">
                <span className="flex-1 font-medium">{c.label}{c.weight ? <span className="ml-2 text-xs text-muted">{Math.round(c.weight * 100)}% of score</span> : null}</span>
                <span className={cn("w-10 text-right text-lg font-semibold tabular-nums", scoreTone(c.score))}>{c.score ?? "—"}</span>
              </div>
              <ReadyBar value={c.score} />
              {c.reason && <p className="text-sm text-muted">{c.reason}</p>}
              {c.reviewed && <p className="text-xs text-success">Corrected by our team (AI score {c.ai_score})</p>}
            </div>
          ))}
        </Card>
      </section>

      {!!e.red_flags?.length && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-xl font-semibold"><ShieldAlert className="size-5 text-danger" />Red flags to fix first</h2>
          <div className="flex flex-col gap-3">
            {e.red_flags.map((f, i) => (
              <Card key={i} className={cn("flex flex-col gap-2 border-l-4 p-5", f.severity === "high" ? "border-l-danger" : "border-l-warning")}>
                <p className="font-medium">{f.text ?? f.explanation}</p>
                <p className="flex items-start gap-2 text-muted"><Quote className="mt-1 size-3.5 shrink-0" /><span><Mark>“{f.evidence}”</Mark></span></p>
                {f.position && <a href={`#q${f.position}`} className="text-sm font-medium text-primary hover:underline">Question {f.position}</a>}
              </Card>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <ListCard title="What went well" icon={CheckCircle2} tone="text-success" items={e.strengths} />
        <ListCard title="What to work on" icon={AlertTriangle} tone="text-warning" items={e.improvements} />
      </div>
      {!!e.prep_plan?.length && <ListCard title="Your prep plan" icon={FileText} tone="text-primary" items={e.prep_plan} />}
      {!!e.recommended_questions?.length && (
        <ListCard title="Questions to practise next" icon={Mic} tone="text-primary" items={e.recommended_questions.map((q) => `${q.text} (${q.topic})`)} />
      )}

      <section>
        <h2 className="mb-3 text-xl font-semibold">Question by question</h2>
        <div className="flex flex-col gap-3">{r.questions.map((q) => <QuestionCard key={q.session_question_id} q={q} sessionId={r.session_id} reload={reload} />)}</div>
      </section>
    </>
  );
}

function QuestionCard({ q, sessionId, reload }: { q: ReportQuestion; sessionId: string; reload: () => void }) {
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [video, setVideo] = React.useState<{ url: string; mime: string } | null>(null);
  const f = q.feedback;
  const left = daysLeft(q.answer?.recording_expires_at);
  return (
    <details id={`q${q.position}`} className="group rounded-[12px] border border-border" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-semibold">{q.position}</span>
        <span className="flex-1">
          <span className="block font-medium">{q.is_follow_up && <span className="mr-1 text-xs font-semibold text-ai">Follow-up</span>}{q.text}</span>
          {q.provenance && <span className="text-xs text-muted">{q.provenance.label}</span>}
        </span>
        {f ? <span className={cn("text-lg font-semibold tabular-nums", scoreTone(f.score))}>{f.score}</span> : <span className="text-xs text-muted">{q.answer ? "Not graded" : "Not answered"}</span>}
        <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" />
      </summary>
      {open && (
        <div className="flex flex-col gap-4 border-t border-border p-4">
          {q.transcript ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-semibold text-muted">Your answer (transcript)</p>
              <p className="whitespace-pre-wrap rounded-[10px] bg-surface p-3 text-sm">{q.transcript.text || "(no speech detected)"}</p>
              {q.transcript.note && <p className="flex items-start gap-1.5 text-sm text-warning"><Info className="mt-0.5 size-4 shrink-0" />{q.transcript.note}</p>}
              <p className="text-xs text-muted">{q.transcript.word_count} words{q.transcript.words_per_minute ? ` · ${Math.round(q.transcript.words_per_minute)} words per minute` : ""}{q.timed_out ? " · ran out of time" : ""}</p>
              <div className="flex flex-wrap gap-2">
                {q.answer?.recording_status === "uploaded" && (
                  <Button size="sm" variant="secondary" onClick={async () => setVideo(await recordingUrl(sessionId, q.answer!.id))}><Play /> Play recording</Button>
                )}
                {q.answer?.recording_status === "uploaded" && (
                  <Button size="sm" variant="ghost" onClick={async () => { await deleteRecording(sessionId, q.answer!.id); toast({ title: "Recording deleted" }); setVideo(null); reload(); }}><Trash2 /> Delete recording</Button>
                )}
                {q.answer && !q.answer.transcript_flagged_at && (
                  <Button size="sm" variant="ghost" onClick={async () => { await flagTranscript(sessionId, q.answer!.id); toast({ title: "Thanks. Our team will check this transcript." }); reload(); }}><Flag /> This transcript is wrong</Button>
                )}
              </div>
              {left !== null && q.answer?.recording_status === "uploaded" && <p className="text-xs text-muted">Recording deleted automatically in {left} day{left === 1 ? "" : "s"}.</p>}
              {video && (video.mime.startsWith("audio") ? <audio src={video.url} controls autoPlay className="w-full" /> : <video src={video.url} controls autoPlay className="w-full max-w-xl rounded-[12px] bg-black" />)}
            </div>
          ) : (
            <p className="text-sm text-muted">{q.answer ? "There is no transcript for this answer (the recording could not be uploaded), so it wasn't graded." : "You didn't answer this question."}</p>
          )}

          {f && (
            <>
              <p className="text-sm">{f.feedback}</p>
              {f.reviewed && <p className="text-sm text-success">Score corrected by our team (AI score {f.ai_score}){f.review_comment ? `: ${f.review_comment}` : ""}</p>}
              <div className="flex flex-col divide-y divide-border rounded-[10px] border border-border">
                {f.criteria.map((c) => (
                  <div key={c.key} className="flex flex-col gap-1 p-3 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="flex-1 font-medium capitalize">{c.key === "delivery" ? "Organisation and delivery" : c.key}</span>
                      <span className={cn("font-semibold tabular-nums", scoreTone(c.score))}>{c.score ?? "not scored"}</span>
                    </div>
                    <p className="text-muted">{c.reason}</p>
                    {c.evidence.map((ev) => (
                      <p key={ev} className="flex items-start gap-1.5 text-xs text-muted">{c.measured ? <Info className="mt-0.5 size-3 shrink-0" /> : <Quote className="mt-0.5 size-3 shrink-0" />}{c.measured ? ev : `“${ev}”`}</p>
                    ))}
                  </div>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {!!f.should_cover.length && <MiniList title="A strong answer would cover" items={f.should_cover} />}
                {!!f.keep_phrases.length && <MiniList title="Your words worth keeping" items={f.keep_phrases.map((p) => `“${p}”`)} />}
              </div>
              {!!f.unverifiable_claims.length && (
                <p className="text-xs text-muted"><Sparkles className="mr-1 inline size-3" />We couldn't check these against verified facts, so they weren't marked right or wrong: {f.unverifiable_claims.join("; ")}</p>
              )}
            </>
          )}
        </div>
      )}
    </details>
  );
}

function ListCard({ title, items, icon: I, tone }: { title: string; items: string[]; icon: React.ComponentType<{ className?: string }>; tone: string }) {
  if (!items.length) return null;
  return (
    <Card className="flex flex-col gap-2 p-5">
      <p className="flex items-center gap-2 font-semibold"><I className={cn("size-5", tone)} />{title}</p>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </Card>
  );
}

function MiniList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-[10px] bg-surface p-3 text-sm">
      <p className="mb-1 font-medium">{title}</p>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-muted">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </div>
  );
}

function FlagButton({ id, flagged }: { id: string; flagged: boolean }) {
  const toast = useToast();
  const [done, setDone] = React.useState(flagged);
  if (done) return <span className="inline-flex items-center gap-1.5 px-2 text-sm text-muted"><Flag className="size-4" />Review requested</span>;
  return (
    <Button variant="secondary" onClick={async () => {
      const reason = window.prompt("What looks wrong? Our team will review this interview. This also lets them watch its recordings.");
      if (!reason || reason.trim().length < 5) return;
      try { await flagSession(id, reason.trim()); setDone(true); toast({ title: "Thanks. Our team will review this interview." }); }
      catch (e) { toast({ title: (e as ApiError).message }); }
    }}><Flag /> Ask for a review</Button>
  );
}

function DeleteButtons({ r }: { r: Report }) {
  const toast = useToast();
  const router = useRouter();
  return (
    <>
      {r.questions.some((q) => q.answer?.recording_status === "uploaded") && (
        <Button variant="ghost" onClick={async () => { if (!window.confirm("Delete all recordings of this interview? Your transcripts and feedback stay.")) return; await deleteRecordings(r.session_id); toast({ title: "Recordings deleted" }); window.location.reload(); }}>
          <Trash2 /> Delete recordings
        </Button>
      )}
      <Button variant="ghost" onClick={async () => { if (!window.confirm("Delete this interview, its recordings, transcripts and report?")) return; await deleteSession(r.session_id); router.push("/interviews"); }}>
        <Trash2 /> Delete interview
      </Button>
    </>
  );
}
