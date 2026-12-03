"use client";
import { ClipboardCheck } from "lucide-react";
import * as React from "react";
import Link from "next/link";
import { Badge, Banner, cn, SkeletonTable, EmptyState, PageHeader, TableFrame } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";

interface Row {
  session_id: string; student_first_name: string; interview_type: string; status: string; pipeline_state: string; pipeline_error: string | null;
  overall_score: number | null; readiness: string | null; needs_review: boolean; review_reasons: string[]; flagged_for_review_at: string | null;
  flag_reason: string | null; transcripts_flagged: number; ended_at: string | null; resolved_at: string | null; model: string | null; prompt_version: string | null;
}

/** Low-confidence and guardrail-retried evaluations, student-flagged sessions and transcripts, and failed pipelines. */
export default function Reviews() {
  const [status, setStatus] = React.useState<"open" | "all">("open");
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => { setRows(null); admin<{ data: Row[] }>(`reviews?status=${status}`).then((r) => setRows(r.data)).catch((e: ApiError) => setErr(e.message)); }, [status]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Review queue" lead="Check the AI's scores against the transcript and correct them with a reason."
        actions={<><div className="inline-flex w-fit gap-1 rounded-full border border-border bg-bg p-1 text-sm shadow-card">{(["open", "all"] as const).map((s) => <button key={s} onClick={() => setStatus(s)} className={cn("rounded-full px-3.5 py-1.5 font-medium transition-colors", status === s ? "bg-primary text-primary-fg" : "text-muted hover:text-text")}>{s === "open" ? "Open" : "All"}</button>)}</div></>} />
      {err && <Banner tone="danger">{err}</Banner>}
      {!rows ? <SkeletonTable /> : !rows.length ? <EmptyState icon={ClipboardCheck} title="Nothing to review" body="Reports the AI wasn't sure about will appear here for a person to check." /> : (
        <TableFrame><table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="p-2">Ended</th><th className="p-2">Student</th><th className="p-2">Interview</th><th className="p-2">Score</th><th className="p-2">Why it's here</th><th className="p-2">Model</th></tr></thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.session_id} className="hover:bg-surface">
                <td className="p-2 whitespace-nowrap"><Link className="text-primary hover:underline" href={`/reviews/${r.session_id}`}>{r.ended_at ? new Date(r.ended_at).toLocaleString("en-GB") : "—"}</Link></td>
                <td className="p-2">{r.student_first_name}</td>
                <td className="p-2">{r.interview_type}</td>
                <td className="p-2 tabular-nums">{r.overall_score ?? "—"}</td>
                <td className="flex flex-wrap gap-1 p-2">
                  {r.flagged_for_review_at && <Badge tone="disputed" icon={false}>Student asked for review</Badge>}
                  {r.transcripts_flagged > 0 && <Badge tone="stale" icon={false}>{r.transcripts_flagged} transcript(s) flagged</Badge>}
                  {r.pipeline_state === "failed" && <Badge tone="disputed" icon={false}>Pipeline failed</Badge>}
                  {r.review_reasons.map((x) => <Badge key={x} tone="neutral" icon={false}>{x.replace(/_/g, " ")}</Badge>)}
                  {r.resolved_at && <Badge tone="verified" icon={false}>Reviewed</Badge>}
                </td>
                <td className="p-2 text-xs text-muted">{r.model}<br />{r.prompt_version}</td>
              </tr>
            ))}
          </tbody>
        </table></TableFrame>
      )}
    </div>
  );
}
