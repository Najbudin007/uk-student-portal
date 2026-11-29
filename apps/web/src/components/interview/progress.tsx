"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Target, Trophy, ListOrdered } from "lucide-react";
import { Button, Card, cn } from "@repo/ui";
import { ReadinessPill, TypeIcon, scoreTone } from "./ui";
import { RUBRIC, interviewType } from "@/lib/interview/engine";
import type { CriterionKey, StoredSession } from "@/lib/interview/types";

const withReport = (xs: StoredSession[]) => xs.filter((s) => s.report);

/** Score trend, best score and the area to focus on next (INT-6). */
export function ProgressPanel({ sessions }: { sessions: StoredSession[] }) {
  const done = withReport(sessions);
  if (!done.length) return null;
  const chrono = [...done].reverse();
  const scores = chrono.map((s) => s.report!.overall);
  const best = Math.max(...scores);
  const latest = done[0]!.report!;
  const recent = done.slice(0, 3);
  const avg = (k: CriterionKey) => Math.round(recent.reduce((a, s) => a + (s.report!.criteria.find((c) => c.key === k)?.score ?? 0), 0) / recent.length);
  const focus = [...RUBRIC].sort((a, b) => avg(a.key) - avg(b.key))[0]!;
  const delta = scores.length > 1 ? scores.at(-1)! - scores.at(-2)! : null;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div><p className="text-xs text-muted">Latest</p><p className="flex items-center gap-2"><span className={cn("text-3xl font-semibold tabular-nums", scoreTone(latest.overall))}>{latest.overall}</span>{delta !== null && <span className={cn("text-sm font-medium", delta >= 0 ? "text-success" : "text-danger")}>{delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}</span>}</p></div>
          <div><p className="text-xs text-muted">Best</p><p className="flex items-center gap-1.5 text-3xl font-semibold tabular-nums"><Trophy className="size-5 text-warning" />{best}</p></div>
          <div><p className="text-xs text-muted">Interviews</p><p className="flex items-center gap-1.5 text-3xl font-semibold tabular-nums"><ListOrdered className="size-5 text-muted" />{done.length}</p></div>
          <ReadinessPill readiness={latest.readiness} className="ml-auto" />
        </div>
        <Trend scores={scores} />
      </Card>
      <Card className="flex flex-col gap-3 border-primary/30 bg-primary-soft/40 p-5">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary"><Target className="size-4" />Focus next</p>
        <p className="text-lg font-semibold">{focus.label}</p>
        <p className="text-sm text-muted">Your average over the last {recent.length} interview{recent.length > 1 ? "s" : ""} is <b className={scoreTone(avg(focus.key))}>{avg(focus.key)}</b>. {focus.signals}.</p>
        <div className="mt-auto flex flex-col gap-1.5">
          {RUBRIC.map((r) => (
            <div key={r.key} className="flex items-center gap-2 text-xs">
              <span className="w-40 shrink-0 truncate text-muted">{r.label}</span>
              <span className="h-1.5 flex-1 rounded-full bg-surface-2"><span className={cn("block h-full rounded-full", avg(r.key) >= 75 ? "bg-success" : avg(r.key) >= 55 ? "bg-warning" : "bg-danger")} style={{ width: `${avg(r.key)}%` }} /></span>
              <span className="w-6 text-right tabular-nums">{avg(r.key)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Trend({ scores }: { scores: number[] }) {
  if (scores.length < 2) return <p className="text-sm text-muted">Do another interview to see your progress over time.</p>;
  const w = 600, h = 140, pad = 16;
  const xs = scores.map((_, i) => pad + (i * (w - pad * 2)) / (scores.length - 1));
  const ys = scores.map((s) => h - pad - (s / 100) * (h - pad * 2));
  const line = xs.map((x, i) => `${i ? "L" : "M"}${x},${ys[i]}`).join(" ");
  const y70 = h - pad - 0.7 * (h - pad * 2);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-36 w-full" role="img" aria-label={`Scores over time: ${scores.join(", ")}`}>
      <line x1={pad} x2={w - pad} y1={y70} y2={y70} stroke="var(--border)" strokeDasharray="4 4" />
      <text x={w - pad} y={y70 - 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">assessor bar 70</text>
      <path d={`${line} L${xs.at(-1)},${h - pad} L${xs[0]},${h - pad} Z`} fill="var(--primary)" opacity=".08" />
      <path d={line} fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinejoin="round" />
      {xs.map((x, i) => <circle key={i} cx={x} cy={ys[i]} r="4" fill="var(--bg)" stroke="var(--primary)" strokeWidth="2" />)}
    </svg>
  );
}

export function SessionList({ sessions, limit }: { sessions: StoredSession[]; limit?: number }) {
  const items = withReport(sessions).slice(0, limit);
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-bg">
      {items.map((s) => {
        const t = interviewType(s.config.type);
        return (
          <li key={s.config.id}>
            <Link href={`/interviews/${s.config.id}/report`} className="flex items-center gap-3 p-4 hover:bg-surface">
              <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-surface-2 text-muted"><TypeIcon t={t} className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{t.name}</span>
                <span className="block truncate text-sm text-muted">{s.config.profile.course} · {new Date(s.ended_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}{s.status === "ended_early" ? " · ended early" : ""}</span>
              </span>
              <ReadinessPill readiness={s.report!.readiness} className="hidden sm:inline-flex" />
              <span className={cn("w-10 text-right text-xl font-semibold tabular-nums", scoreTone(s.report!.overall))}>{s.report!.overall}</span>
              <ArrowRight className="size-4 text-muted" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function StartCards({ compact }: { compact?: boolean }) {
  const types = ["uk_pre_cas_recorded", "uk_credibility_live", "uk_ukvi_credibility", "warm_up"] as const;
  return (
    <div className={cn("grid gap-3", compact ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2")}>
      {types.map((code) => {
        const t = interviewType(code);
        return (
          <Link key={code} href={`/interviews/new?type=${code}`} className="group flex flex-col gap-2 rounded-[14px] border border-border bg-bg p-4 transition-colors hover:border-primary/50 hover:bg-primary-soft/30">
            <span className="flex items-center gap-2 font-semibold"><TypeIcon t={t} className="size-5 text-primary" />{t.short}</span>
            <span className="text-xs text-muted">{t.minutes} · {t.format === "recorded" ? "recorded" : "live with follow-ups"}</span>
            {!compact && <span className="text-sm text-muted">{t.explain}</span>}
            <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary">Start <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
          </Link>
        );
      })}
    </div>
  );
}

export function EmptyReports() {
  return (
    <Card className="flex flex-col items-center gap-3 p-8 text-center">
      <p className="text-lg font-semibold">No interviews yet</p>
      <p className="max-w-md text-sm text-muted">Your reports will appear here. Start with the 5-minute warm-up, or look at a sample report first.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild><Link href="/interviews/new?type=warm_up">Start the warm-up</Link></Button>
        <Button asChild variant="secondary"><Link href="/interviews/demo/report">See a sample report</Link></Button>
      </div>
    </Card>
  );
}
