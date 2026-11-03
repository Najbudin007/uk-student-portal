"use client";
import * as React from "react";
import Link from "next/link";
import { AIGuidanceCard, Badge, Banner, Button, Card, ScoreBar, Switch, DisclaimerNote, cn } from "@repo/ui";
import type { WritingResult } from "@/lib/mock-ai/ielts";

const TONE: Record<string, string> = { grammar: "decoration-danger bg-danger-soft/60", lexical_resource: "decoration-warning bg-warning-soft/70", coherence_cohesion: "decoration-ai bg-ai-soft", task_response: "decoration-primary bg-primary-soft" };

export function WritingResultView({ r, essay, prompt, target }: { r: WritingResult; essay: string; prompt: string; target?: number }) {
  const [improved, setImproved] = React.useState(false);
  const [active, setActive] = React.useState<number | null>(null);
  const parts: React.ReactNode[] = [];
  let pos = 0;
  r.highlights.forEach((h, i) => {
    if (h.start < pos) return;
    parts.push(essay.slice(pos, h.start));
    parts.push(
      <button key={i} type="button" onClick={() => setActive(active === i ? null : i)} aria-expanded={active === i}
        className={cn("rounded-sm px-0.5 underline decoration-2 underline-offset-4", TONE[h.type], active === i && "ring-2 ring-ring")}>{h.text}</button>,
    );
    pos = h.end;
  });
  parts.push(essay.slice(pos));
  const a = active !== null ? r.highlights[active] : null;

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div className="text-center sm:w-40">
          <p className="text-xs text-muted">Estimated overall</p>
          <p className="text-5xl font-semibold tabular-nums">{r.overall.toFixed(1)}</p>
          <Badge tone="ai" className="mt-1">AI estimate</Badge>
        </div>
        <div className="flex flex-1 flex-col gap-3">
          {r.criteria.map((c) => <ScoreBar key={c.key} label={c.label} value={c.band} max={9} target={target} display={c.band.toFixed(1)} />)}
        </div>
      </Card>
      <p className="-mt-3 text-xs text-muted">Estimated band, not an official IELTS score. {r.runs} independent evaluations · confidence {r.confidence}. {r.word_count} words.</p>
      {r.penalty_note && <Banner tone="warning">{r.penalty_note}</Banner>}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Your essay</h2>
            <label className="flex items-center gap-2 text-sm">Improved version<Switch checked={improved} onCheckedChange={setImproved} /></label>
          </div>
          <p className="text-sm text-muted">{prompt}</p>
          <Card className="whitespace-pre-wrap p-4 leading-relaxed">{improved ? r.improved : parts}</Card>
          {!improved && <p className="text-xs text-muted">Tap a highlighted phrase to see the comment. <span className="rounded-sm bg-danger-soft px-1">Grammar</span> <span className="rounded-sm bg-warning-soft px-1">Vocabulary</span></p>}
          {a && !improved && (
            <AIGuidanceCard title="Comment">
              <p><b>“{a.text}”</b> → <b className="text-success">“{a.suggestion}”</b></p>
              <p className="mt-1">{a.comment}</p>
            </AIGuidanceCard>
          )}
        </div>
        <aside className="flex flex-col gap-3">
          <AIGuidanceCard title="Feedback by criterion">
            <ul className="flex flex-col gap-3">{r.criteria.map((c) => <li key={c.key}><p className="font-semibold">{c.label} · {c.band.toFixed(1)}</p><p>{c.comment}</p></li>)}</ul>
          </AIGuidanceCard>
          {r.strengths.length > 0 && <Card className="p-4 text-sm"><p className="mb-1 font-semibold text-success">What went well</p><ul className="list-disc pl-4">{r.strengths.map((x) => <li key={x}>{x}</li>)}</ul></Card>}
          <Button asChild><Link href={r.next_drill.href}>{r.next_drill.label}</Link></Button>
          <Button asChild variant="secondary"><Link href="/prep/ielts/writing">Try another essay</Link></Button>
        </aside>
      </div>
      <DisclaimerNote>AI feedback is an estimate to help you practise. Your real IELTS result may differ.</DisclaimerNote>
    </div>
  );
}
