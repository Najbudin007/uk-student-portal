"use client";
import Link from "next/link";
import { PenLine, BookOpen, Headphones, Mic, PlayCircle, Lock } from "lucide-react";
import { Badge, Button, Card, ScoreBar, SectionHeading, AIGuidanceCard } from "@repo/ui";
import { FlagGate, PageTitle } from "@/components/domain";
import { IELTS_DRILLS, IELTS_PROGRESS } from "@/lib/mock-ai/ielts";
import { useAllShortlistItems } from "@/lib/store";
import { itemByCourseId } from "@/lib/search";

const ICON = { writing: PenLine, reading: BookOpen, listening: Headphones, speaking: Mic, all: PlayCircle } as const;

export default function Page() { return <FlagGate flag="phase3.ielts" title="IELTS practice"><Hub /></FlagGate>; }

function Hub() {
  const items = useAllShortlistItems().map((i) => itemByCourseId(i.course_id)).filter(Boolean);
  const target = items.reduce((m, it) => Math.max(m, it!.english.ielts?.overall ?? 0), 0) || 6.5;
  const wTarget = items.reduce((m, it) => Math.max(m, it!.english.ielts?.components.writing ?? 0), 0) || 6.0;
  return (
    <div className="container-page flex flex-col gap-8 pb-10">
      <PageTitle title="IELTS Academic practice" sub={`Your target from your shortlist: ${target.toFixed(1)} overall, writing ${wTarget.toFixed(1)}`} />
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {IELTS_PROGRESS.skills.map((s) => {
          const Icon = ICON[s.skill];
          const t = s.skill === "writing" ? wTarget : target - 0.5;
          return (
            <Card key={s.skill} className="flex flex-col gap-2 p-4">
              <span className="flex items-center gap-2 text-sm font-medium capitalize"><Icon className="size-4 text-primary" />{s.skill}</span>
              <span className="text-3xl font-semibold tabular-nums">{s.estimate.toFixed(1)}</span>
              <ScoreBar label="Estimate" value={s.estimate} max={9} target={t} display="" />
              <span className="flex items-end gap-0.5" aria-label={`Trend: ${s.history.join(", ")}`}>{s.history.map((h, i) => <span key={i} className="w-3 rounded-t-sm bg-primary/50" style={{ height: `${(h - 4) * 8}px` }} />)}</span>
              {s.estimate < t && <Badge tone="gap">Below target</Badge>}
            </Card>
          );
        })}
      </section>
      <p className="-mt-6 text-xs text-muted">Estimated bands from your practice, not official IELTS scores.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Continue where you left off</p>
          <p className="text-lg font-semibold">Writing Task 2: Discuss both views</p>
          <p className="text-sm text-muted">Draft saved 2 days ago · 186 words</p>
          <Button asChild className="self-start"><Link href="/prep/ielts/writing">Continue</Link></Button>
        </Card>
        <AIGuidanceCard title="Recommended drill">
          <p>Writing is your weakest skill (6.0 vs {wTarget.toFixed(1)} needed). Your last essay lost marks for subject–verb agreement and uncountable nouns. Try a Task 2 essay and focus on grammar accuracy.</p>
          <Button asChild size="sm" className="mt-3 bg-ai hover:bg-ai/90"><Link href="/prep/ielts/writing">Start writing drill</Link></Button>
        </AIGuidanceCard>
      </div>
      <section>
        <SectionHeading title="Drills and mock tests" />
        <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {IELTS_DRILLS.map((d) => {
            const Icon = ICON[d.skill];
            return (
              <li key={d.id}>
                <Card className="flex h-full items-center gap-3 p-4">
                  <Icon className="size-6 shrink-0 text-primary" />
                  <div className="flex-1"><p className="font-medium">{d.title}</p><p className="text-sm text-muted">{d.minutes} min</p></div>
                  {d.ready ? <Button asChild size="sm" variant="secondary"><Link href={d.href}>Start</Link></Button> : <Badge icon={false}><Lock className="size-3" />Prototype</Badge>}
                </Card>
              </li>
            );
          })}
        </ul>
      </section>
      <Link href="/prep/ielts/results/writing-demo" className="text-sm font-medium text-primary hover:underline">See an example writing result →</Link>
    </div>
  );
}
