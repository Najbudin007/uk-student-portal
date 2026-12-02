"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { Play, Quote, RotateCcw } from "lucide-react";
import { Badge, Banner, Button, Card, Field, Input, Switch, Textarea, cn, useToast } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Report = any;

export default function SessionReview() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const [r, setR] = React.useState<Report | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState("");
  const [comment, setComment] = React.useState("");
  const [overall, setOverall] = React.useState("");
  const [criteria, setCriteria] = React.useState<Record<string, string>>({});
  const [answers, setAnswers] = React.useState<Record<number, { score: string; comment: string }>>({});
  const [visible, setVisible] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [videos, setVideos] = React.useState<Record<string, string>>({});

  const load = React.useCallback(() => admin<{ data: Report }>(`sessions/${id}`).then((x) => setR(x.data)).catch((e: ApiError) => setErr(e.message)), [id]);
  React.useEffect(() => { void load(); }, [load]);

  const save = async () => {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { reason, comment: comment || null, visible_to_student: visible };
      if (overall !== "") body.overall_score_override = Number(overall);
      const c = Object.fromEntries(Object.entries(criteria).filter(([, v]) => v !== "").map(([k, v]) => [k, Number(v)]));
      if (Object.keys(c).length) body.criteria_overrides = c;
      const a = Object.entries(answers).filter(([, v]) => v.score !== "").map(([k, v]) => ({ session_question_id: Number(k), score: Number(v.score), comment: v.comment || null }));
      if (a.length) body.answer_overrides = a;
      setR((await admin<{ data: Report }>(`sessions/${id}/review`, { method: "POST", body })).data);
      setReason(""); setComment(""); setOverall(""); setCriteria({}); setAnswers({});
      toast({ title: "Review saved. The student sees the corrected scores." });
    } catch (e) { toast({ title: (e as ApiError).message }); } finally { setBusy(false); }
  };

  if (err) return <Banner tone="danger">{err}</Banner>;
  if (!r) return <p className="text-muted">Loading…</p>;
  const e = r.evaluation;
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold">{r.interview.type_name} · {r.student?.first_name} {r.student?.last_name}</h1>
        <p className="text-sm text-muted">{r.application.course} · {r.application.university} · {r.interview.mode} · ended {r.ended_at && new Date(r.ended_at).toLocaleString("en-GB")}</p>
      </header>
      {r.flag_reason && <Banner tone="warning" title="The student asked for a review">{r.flag_reason}</Banner>}
      {r.pipeline.state === "failed" && (
        <Banner tone="danger" title="Evaluation failed" action={<Button size="sm" onClick={async () => { await admin(`sessions/${id}/retry-evaluation`, { method: "POST" }); toast({ title: "Re-queued" }); load(); }}><RotateCcw /> Re-run</Button>}>
          The credit was refunded automatically.
        </Banner>
      )}
      {e && (
        <Card className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-3xl font-semibold tabular-nums">{e.overall_score}</span>
            <Badge tone="neutral" icon={false}>{e.readiness}</Badge>
            {e.ai_overall_score !== e.overall_score && <span className="text-sm text-muted">AI score {e.ai_overall_score}</span>}
            <span className="ml-auto text-xs text-muted">{e.model} · {e.prompt_version} · rubric {e.rubric.code} v{e.rubric.version} · {e.transcription.provider} {e.transcription.model} · confidence {e.confidence ?? "—"}</span>
          </div>
          {!!e.review_reasons?.length && <div className="flex flex-wrap gap-1">{e.review_reasons.map((x: string) => <Badge key={x} tone="stale" icon={false}>{x.replace(/_/g, " ")}</Badge>)}</div>}
          <table className="text-sm">
            <tbody>{(e.criteria ?? []).map((c: any) => (
              <tr key={c.key} className="border-t border-border"><td className="py-1.5 pr-3">{c.label}</td><td className="w-14 tabular-nums">{c.score ?? "—"}{c.reviewed && <span className="text-xs text-success"> (AI {c.ai_score})</span>}</td><td className="text-muted">{c.reason}</td></tr>
            ))}</tbody>
          </table>
          {!!e.reviews?.length && (
            <div className="text-xs text-muted">{e.reviews.map((rv: any, i: number) => <p key={i}>{new Date(rv.created_at).toLocaleString("en-GB")} · {rv.first_name} {rv.last_name}: {rv.reason}</p>)}</div>
          )}
        </Card>
      )}

      <section className="flex flex-col gap-3">
        {r.questions.map((q: any) => (
          <Card key={q.session_question_id} className="flex flex-col gap-3 p-5">
            <p className="font-medium">{q.position}. {q.is_follow_up && <span className="text-xs uppercase text-ai">Follow-up </span>}{q.text}</p>
            {q.transcript ? (
              <div className="flex flex-col gap-1">
                <p className={cn("rounded-md bg-surface p-3 text-sm", q.transcript.low_confidence && "border border-warning")}>{q.transcript.text}</p>
                <p className="text-xs text-muted">{q.transcript.provider} {q.transcript.model} · confidence {q.transcript.confidence ?? "—"}{q.transcript.low_confidence ? " · LOW" : ""}{q.answer?.transcript_flagged_at ? " · student says the transcript is wrong" : ""}</p>
                {r.recordings_visible && q.answer?.recording_status === "uploaded" && (
                  videos[q.answer.id]
                    ? <video src={videos[q.answer.id]} controls className="max-w-md rounded-md bg-black" />
                    : <Button size="sm" variant="secondary" className="self-start" onClick={async () => { const v = await admin<{ data: { url: string } }>(`sessions/${id}/answers/${q.answer.id}/recording`); setVideos((x) => ({ ...x, [q.answer.id]: v.data.url })); }}><Play /> Play (student-flagged session)</Button>
                )}
              </div>
            ) : <p className="text-sm text-muted">No transcript.</p>}
            {q.feedback && (
              <div className="flex flex-col gap-2 text-sm">
                <p>Score <b>{q.feedback.score}</b> ({q.feedback.verdict}) · confidence {q.feedback.confidence} · {q.feedback.llm_attempts} model call(s){q.feedback.needs_review ? ` · review: ${q.feedback.review_reasons.join(", ")}` : ""}</p>
                {q.feedback.criteria.map((c: any) => (
                  <div key={c.key} className="border-l-2 border-border pl-3">
                    <p><b className="capitalize">{c.key}</b> {c.score ?? "not scored"} — {c.reason}</p>
                    {c.evidence.map((ev: string) => <p key={ev} className="flex gap-1 text-xs text-muted"><Quote className="size-3" />{ev}</p>)}
                  </div>
                ))}
                {!!q.feedback.red_flags.length && <p className="text-danger">Red flags: {q.feedback.red_flags.map((f: any) => `${f.type} ("${f.evidence}")`).join("; ")}</p>}
                <div className="flex flex-wrap items-end gap-2">
                  <Field id={`a${q.session_question_id}`} label="Corrected answer score" className="w-44"><Input inputMode="numeric" value={answers[q.session_question_id]?.score ?? ""} onChange={(ev) => setAnswers((x) => ({ ...x, [q.session_question_id]: { score: ev.target.value.replace(/\D/g, ""), comment: x[q.session_question_id]?.comment ?? "" } }))} /></Field>
                  <Field id={`ac${q.session_question_id}`} label="Comment for the student" className="flex-1"><Input value={answers[q.session_question_id]?.comment ?? ""} onChange={(ev) => setAnswers((x) => ({ ...x, [q.session_question_id]: { score: x[q.session_question_id]?.score ?? "", comment: ev.target.value } }))} /></Field>
                </div>
              </div>
            )}
          </Card>
        ))}
      </section>

      {e && (
        <Card className="sticky bottom-4 flex flex-col gap-3 p-5 shadow-lg">
          <p className="font-semibold">Correct the evaluation</p>
          <div className="flex flex-wrap gap-2">
            <Field id="overall" label="Overall" className="w-28"><Input inputMode="numeric" value={overall} onChange={(ev) => setOverall(ev.target.value.replace(/\D/g, ""))} /></Field>
            {(e.criteria ?? []).map((c: any) => (
              <Field key={c.key} id={`c-${c.key}`} label={c.key} className="w-28"><Input inputMode="numeric" value={criteria[c.key] ?? ""} onChange={(ev) => setCriteria((x) => ({ ...x, [c.key]: ev.target.value.replace(/\D/g, "") }))} /></Field>
            ))}
          </div>
          <Field id="reason" label="Reason (required, kept in the audit log)"><Textarea rows={2} value={reason} onChange={(ev) => setReason(ev.target.value)} /></Field>
          <Field id="comment" label="Message to the student (optional)"><Input value={comment} onChange={(ev) => setComment(ev.target.value)} /></Field>
          <label className="flex items-center gap-2 text-sm"><Switch checked={visible} onCheckedChange={setVisible} />Show the correction to the student</label>
          <Button className="self-start" disabled={reason.trim().length < 5} loading={busy} onClick={save}>Save review</Button>
        </Card>
      )}
    </div>
  );
}
