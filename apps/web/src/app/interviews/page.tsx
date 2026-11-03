"use client";
import Link from "next/link";
import { Mic, ArrowRight } from "lucide-react";
import { Badge, Button, Card, SectionHeading } from "@repo/ui";
import { FlagGate, PageTitle } from "@/components/domain";
import { INTERVIEW_TYPES } from "@/lib/mock-ai/interview";

const HISTORY = [
  { id: "demo", type: "Pre-CAS interview", course: "MSc Computer Science · Irwell Valley University", date: "2 Nov 2026", score: 68 },
  { id: "demo", type: "Warm-up", course: "MSc Computer Science · Irwell Valley University", date: "28 Oct 2026", score: 61 },
];

export default function Page() {
  return (
    <FlagGate flag="phase3.interview" title="Interview practice">
      <div className="container-page flex flex-col gap-8 pb-10">
        <PageTitle title="Interview practice" sub="Rehearse the conversations that decide applications, with an AI interviewer who follows up on your answers." action={<Button asChild><Link href="/interviews/new"><Mic /> New practice</Link></Button>} />
        <section className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {INTERVIEW_TYPES.map((t) => (
            <Card key={t.code} className="flex flex-col gap-2 p-4">
              <p className="font-semibold">{t.name}</p>
              <p className="text-xs text-muted">{t.who} · {t.minutes}</p>
              <p className="flex-1 text-sm text-muted">{t.explain}</p>
              <Link href={`/interviews/new?type=${t.code}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">Practise <ArrowRight className="size-4" /></Link>
            </Card>
          ))}
        </section>
        <section>
          <SectionHeading title="Your progress" />
          <ul className="divide-y divide-border rounded-[12px] border border-border">
            {HISTORY.map((h, i) => (
              <li key={i} className="flex items-center gap-3 p-3">
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-soft font-semibold text-primary">{h.score}</span>
                <div className="flex-1"><p className="font-medium">{h.type}</p><p className="text-sm text-muted">{h.course} · {h.date}</p></div>
                <Button asChild variant="secondary" size="sm"><Link href={`/interviews/${h.id}/report`}>Report</Link></Button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Practice scores show how prepared you sound. They are not a prediction of any real interview outcome.</p>
          <Badge tone="ai" className="mt-2">AI interviewer · abstract avatar, not a real person</Badge>
        </section>
      </div>
    </FlagGate>
  );
}
