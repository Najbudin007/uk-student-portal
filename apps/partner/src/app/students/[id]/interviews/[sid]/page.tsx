"use client";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Play } from "lucide-react";
import { Badge, Banner, Button, Card, EmptyState, ProgressRing, ScoreBar, useToast, SkeletonPage, PageHeader } from "@repo/ui";
import { ApiError, partner } from "@/lib/api";
import { Notes, type Note } from "@/components/notes";
import { DISCLOSURE, isRole, useMe } from "@/components/shell";
import { READINESS, day, name, type Readiness } from "@/lib/labels";

/* Mirrors core-api ReportBuilder (student view): only stored, validated evaluation data. */
type Criterion = { key: string; label?: string; score: number | null; reason?: string; reviewed?: boolean };
type Flag = { type: string; severity: "high" | "medium"; evidence: string; text?: string; explanation?: string; position?: number | null };
type Question = {
  session_question_id: number; position: number; text: string; topic_label: string | null; is_follow_up: boolean; timed_out: boolean;
  answer: { id: string; duration_ms: number | null; recording_available: boolean } | null;
  transcript: { text: string; low_confidence: boolean; note: string | null; words_per_minute: number | null } | null;
  feedback: { score: number; verdict: string; feedback: string; strengths: string[]; weaknesses: string[]; should_cover: string[]; red_flags: Flag[]; reviewed?: boolean } | null;
};
type Report = {
  status: string; is_demo: boolean; pipeline: { state: string; error: string | null };
  interview: { type_name: string; template: string | null; university?: string | null; pattern_version?: number | null };
  application: { university: string | null; course: string | null };
  started_at: string | null;
  evaluation: null | { overall_score: number; readiness: Readiness; summary: string | null; strengths: string[]; improvements: string[]; reviewed_by_team: boolean;
    criteria?: Criterion[]; red_flags?: Flag[]; prep_plan?: string[]; completed_at: string };
  questions: Question[]; student: { id: string; first_name: string; last_name: string }; notes: Note[];
};

export default function InterviewReport() {
  const { id, sid } = useParams<{ id: string; sid: string }>();
  const me = useMe();
  const toast = useToast();
  const [r, setR] = React.useState<Report | null>(null);
  const [err, setErr] = React.useState(false);
  const [playing, setPlaying] = React.useState<{ answer: string; url: string } | null>(null);
  React.useEffect(() => { partner<{ data: Report }>(`students/${id}/interviews/${sid}`).then((x) => setR(x.data)).catch(() => setErr(true)); }, [id, sid]);
  const play = async (answer: string) => {
    try {
      const u = await partner<{ data: { url: string } }>(`students/${id}/interviews/${sid}/answers/${answer}/recording`);
      setPlaying({ answer, url: u.data.url });
    } catch (e) { toast({ title: (e as ApiError).message }); }
  };
  if (err) return <EmptyState title="Interview not available" body="The student may have stopped sharing, or this interview isn't shared with your consultancy." />;
  if (!r) return <SkeletonPage cards={2} label="Loading interview" />;
  const ev = r.evaluation;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={r.interview.template ?? r.interview.type_name}
        meta={<Link href={`/students/${id}`} className="inline-flex items-center gap-1 hover:text-text"><ArrowLeft className="size-4" /> {name(r.student)}</Link>}
        lead={<>
          {name(r.student)} · {day(r.started_at)}{r.application.university ? ` · ${r.application.university}` : ""}{r.application.course ? `, ${r.application.course}` : ""}
          {r.interview.pattern_version ? ` · pattern v${r.interview.pattern_version}` : ""}
        </>} />

      {!ev ? (
        <Banner tone={r.pipeline.state === "failed" ? "warning" : "info"} title={r.pipeline.state === "failed" ? "This interview couldn't be evaluated" : "Being evaluated"}>
          {r.pipeline.state === "failed" ? "The student's credit was refunded. They can take the interview again." : "Results appear here when the evaluation finishes, usually within a few minutes."}
        </Banner>
      ) : (
        <>
          <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <ProgressRing value={ev.overall_score} size={88} label={<span className="text-xl font-semibold">{ev.overall_score}</span>} tone={ev.readiness === "ready" ? "success" : ev.readiness === "borderline" ? "warning" : "primary"} />
            <div className="flex-1">
              <div className="flex flex-wrap gap-2"><Badge tone={READINESS[ev.readiness].tone} icon={false}>{READINESS[ev.readiness].label}</Badge><Badge tone="ai">AI estimate</Badge>{ev.reviewed_by_team && <Badge tone="verified">Checked by InterviewReady</Badge>}{r.is_demo && <Badge tone="neutral" icon={false}>Free demo (summary)</Badge>}</div>
              {ev.summary && <p className="mt-2 text-sm">{ev.summary}</p>}
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5"><h2 className="mb-3 text-xl font-semibold">Strengths</h2><ul className="list-disc pl-5 text-sm">{ev.strengths.map((x) => <li key={x}>{x}</li>)}</ul></Card>
            <Card className="p-5"><h2 className="mb-3 text-xl font-semibold">To improve</h2><ul className="list-disc pl-5 text-sm">{ev.improvements.map((x) => <li key={x}>{x}</li>)}</ul></Card>
          </div>

          {!!ev.criteria?.length && (
            <Card className="flex flex-col gap-3 p-5">
              <h2 className="text-xl font-semibold">By criterion</h2>
              {ev.criteria.filter((c) => c.score !== null).map((c) => <ScoreBar key={c.key} label={c.label ?? c.key} value={c.score ?? 0} max={100} />)}
            </Card>
          )}

          {!!ev.red_flags?.length && (
            <Card className="flex flex-col gap-3 p-5">
              <h2 className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4 text-warning" /> Red flags</h2>
              {ev.red_flags.map((f, i) => (
                <div key={i} className="rounded-md border border-border p-3 text-sm">
                  <div className="flex gap-2"><Badge tone={f.severity === "high" ? "disputed" : "stale"} icon={false}>{f.severity}</Badge>{f.position ? <span className="text-muted">Question {f.position}</span> : null}</div>
                  <p className="mt-1">{f.explanation ?? f.text}</p>
                  {f.evidence && <p className="mt-1 text-muted">&ldquo;{f.evidence}&rdquo;</p>}
                </div>
              ))}
            </Card>
          )}
          {!!ev.prep_plan?.length && (
            <Card className="p-5"><h2 className="mb-3 text-xl font-semibold">Practice plan</h2><ol className="list-decimal pl-5 text-sm">{ev.prep_plan.map((x) => <li key={x}>{x}</li>)}</ol></Card>
          )}
        </>
      )}

      {r.questions.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Answers</h2>
          {r.questions.map((q) => (
            <Card key={q.session_question_id} className="flex flex-col gap-2 p-5 text-sm">
              <p className="text-xs text-muted">Question {q.position}{q.is_follow_up ? " · follow-up" : ""}{q.topic_label ? ` · ${q.topic_label}` : ""}</p>
              <p className="font-medium">{q.text}</p>
              {!q.answer ? <p className="text-muted">{q.timed_out ? "No answer (time ran out)." : "Not answered."}</p> : (
                <>
                  {q.transcript && (
                    <blockquote className="border-l-2 border-border pl-3 text-muted">
                      {q.transcript.text || <em>No speech detected.</em>}
                      {q.transcript.low_confidence && <span className="mt-1 block text-xs text-warning">{q.transcript.note}</span>}
                    </blockquote>
                  )}
                  {q.answer.recording_available && (
                    playing?.answer === q.answer.id
                      ? <video src={playing.url} controls autoPlay className="w-full max-w-md rounded-md bg-black" />
                      : <Button size="sm" variant="secondary" className="self-start" onClick={() => play(q.answer!.id)}><Play /> Play recording</Button>
                  )}
                  {q.feedback && (
                    <div className="flex flex-col gap-1">
                      <p><span className="font-medium tabular-nums">{q.feedback.score}</span> <span className="text-muted">· {q.feedback.verdict}</span> {q.feedback.reviewed && <Badge tone="verified">Checked</Badge>}</p>
                      <p>{q.feedback.feedback}</p>
                      {!!q.feedback.should_cover.length && <p className="text-muted">A strong answer would cover: {q.feedback.should_cover.join("; ")}</p>}
                    </div>
                  )}
                </>
              )}
            </Card>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">Notes on this interview</h2>
        <Notes studentId={id} sessionId={sid} notes={r.notes} canWrite={isRole(me, "consultancy_owner", "consultancy_counsellor")} onChange={(notes) => setR({ ...r, notes })} />
      </section>
      <p className="text-xs text-muted">Scores, readiness and red flags are AI estimates from a practice interview, not a prediction of any admission or visa decision. {DISCLOSURE}</p>
    </div>
  );
}
