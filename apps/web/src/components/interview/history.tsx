"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Mic } from "lucide-react";
import { Button, Card, cn, SkeletonList } from "@repo/ui";
import { ReadinessPill, TypeIcon, formatDate, scoreTone } from "@/components/interview/ui";
import { getHistory } from "@/lib/interview/client";
import { TYPE_NAME, type HistoryItem, type Progress } from "@/lib/interview/types";

const statusLabel = (h: HistoryItem) =>
  h.status === "in_progress" || h.status === "scheduled" ? "In progress" : h.pipeline_state === "failed" ? "Evaluation failed"
    : ["queued", "transcribing", "evaluating"].includes(h.pipeline_state) ? "Preparing report" : h.status === "abandoned" ? "Ended early, no report" : null;

export function HistoryList({ limit, emptyAction = true }: { limit?: number; emptyAction?: boolean }) {
  const [items, setItems] = React.useState<HistoryItem[] | null>(null);
  const [cursor, setCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const more = async (c?: string | null) => {
    setLoading(true);
    try { const r = await getHistory(c); setItems((xs) => [...(c ? xs ?? [] : []), ...r.data]); setCursor(r.next_cursor); } finally { setLoading(false); }
  };
  React.useEffect(() => { void more(); }, []);
  if (!items) return <SkeletonList rows={limit ? Math.min(limit, 3) : 4} label="Loading your interviews" />;
  if (!items.length) return <EmptyHistory action={emptyAction} />;
  const shown = limit ? items.slice(0, limit) : items;
  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-bg shadow-card">
        {shown.map((h) => {
          const label = statusLabel(h);
          const href = h.status === "in_progress" || h.status === "scheduled" ? `/interviews/${h.id}/room` : `/interviews/${h.id}/report`;
          const clickable = h.status !== "abandoned";
          const body = (
            <>
              <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary"><TypeIcon format={h.format} type={h.interview_type} className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{h.template ?? h.interview_type_name}{h.purpose === "demo" ? " · free demo" : ""}</span>
                <span className="block truncate text-sm text-muted">{h.course} · {formatDate(h.ended_at ?? h.started_at, { day: "numeric", month: "short" })}{h.mode === "practice" ? " · practice" : ""}</span>
              </span>
              {label ? <span className="text-xs text-muted">{label}</span> : h.readiness && <ReadinessPill readiness={h.readiness} className="hidden sm:inline-flex" />}
              {h.overall_score != null && <span className={cn("w-12 text-right font-display text-2xl font-semibold tabular-nums", scoreTone(h.overall_score))}>{h.overall_score}</span>}
              {clickable && <ArrowRight className="size-4 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-primary" />}
            </>
          );
          return <li key={h.id}>{clickable ? <Link href={href} className="group flex items-center gap-4 p-4 transition-colors hover:bg-surface sm:px-5">{body}</Link> : <div className="flex items-center gap-4 p-4 opacity-70 sm:px-5">{body}</div>}</li>;
        })}
      </ul>
      {!limit && cursor && <Button variant="secondary" loading={loading} onClick={() => more(cursor)} className="self-center">Show more</Button>}
    </div>
  );
}

/** `action={false}` where the page already offers the next step (the dashboard's next-step card). */
export function EmptyHistory({ action = true }: { action?: boolean }) {
  return (
    <Card className="flex flex-col items-center gap-3 p-10 text-center">
      <span className="grid size-12 place-items-center rounded-[14px] bg-primary-soft text-primary"><Mic className="size-6" /></span>
      <p className="text-lg font-semibold">No interviews yet</p>
      <p className="max-w-md text-sm text-muted">{action ? "Your reports will appear here. Start with the free 4-question demo in the Pre-CAS or UKVI format." : "Your reports will appear here after your first interview."}</p>
      {action && <Button asChild><Link href="/interviews/new">Start the free demo</Link></Button>}
    </Card>
  );
}

/** Score trend per interview type and the topics to work on (12 §9). */
export function ProgressPanel({ p }: { p: Progress }) {
  const types = Object.entries(p.by_type) as [keyof typeof TYPE_NAME, { latest: number; best: number; count: number }][];
  if (!types.length) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap gap-6">
          {types.map(([t, v]) => (
            <div key={t}>
              <p className="text-xs text-muted">{TYPE_NAME[t]} · {v.count} interview{v.count > 1 ? "s" : ""}</p>
              <p className="flex items-baseline gap-2"><span className={cn("text-3xl font-semibold tabular-nums", scoreTone(v.latest))}>{v.latest}</span><span className="text-sm text-muted">latest · best {v.best}</span></p>
            </div>
          ))}
        </div>
        <Trend points={p.points} />
      </Card>
      <Card className="flex flex-col gap-3 p-5">
        <p className="text-sm font-medium">Topics by average score</p>
        {p.topics.slice(0, 6).map((t) => (
          <div key={t.code} className="flex items-center gap-2 text-sm">
            <span className="w-36 shrink-0 truncate text-muted">{t.label}</span>
            <span className="h-1.5 flex-1 rounded-full bg-surface-2"><span className={cn("block h-full rounded-full", t.average >= 75 ? "bg-success" : t.average >= 55 ? "bg-warning" : "bg-danger")} style={{ width: `${t.average}%` }} /></span>
            <span className="w-7 text-right tabular-nums">{t.average}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}

function Trend({ points }: { points: Progress["points"] }) {
  const series = (["uk_pre_cas", "uk_ukvi"] as const).map((t) => ({ t, pts: points.filter((p) => p.type === t) })).filter((s) => s.pts.length);
  if (!points.length || points.length < 2) return <p className="text-sm text-muted">Do another interview to see your progress over time.</p>;
  const w = 600, h = 140, pad = 16;
  const all = [...points].sort((a, b) => a.completed_at.localeCompare(b.completed_at));
  const x = (p: Progress["points"][number]) => pad + (all.indexOf(p) * (w - pad * 2)) / Math.max(1, all.length - 1);
  const y = (s: number) => h - pad - (s / 100) * (h - pad * 2);
  // Violet means "AI" in this product, so the second series is a neutral step, not --ai.
  const colour = { uk_pre_cas: "var(--primary)", uk_ukvi: "var(--text-muted)" } as const;
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-36 w-full" role="img" aria-label={`Scores over time: ${all.map((p) => `${TYPE_NAME[p.type]} ${p.overall_score}`).join(", ")}`}>
        <line x1={pad} x2={w - pad} y1={y(75)} y2={y(75)} stroke="var(--border)" strokeDasharray="4 4" />
        {series.map((s) => (
          <g key={s.t}>
            <path d={s.pts.map((p, i) => `${i ? "L" : "M"}${x(p)},${y(p.overall_score)}`).join(" ")} fill="none" stroke={colour[s.t]} strokeWidth="2.5" strokeLinejoin="round" />
            {s.pts.map((p) => <circle key={p.session_id} cx={x(p)} cy={y(p.overall_score)} r="4" fill="var(--bg)" stroke={colour[s.t]} strokeWidth="2" />)}
          </g>
        ))}
      </svg>
      <figcaption className="flex gap-4 text-xs text-muted">
        {series.map((s) => <span key={s.t} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: colour[s.t] }} />{TYPE_NAME[s.t]}</span>)}
        <span>Dashed line: 75, interview-ready</span>
      </figcaption>
    </figure>
  );
}
