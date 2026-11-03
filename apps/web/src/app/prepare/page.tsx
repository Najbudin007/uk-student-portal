"use client";
import Link from "next/link";
import { BookOpenCheck, Mic, Headphones, BellRing } from "lucide-react";
import { Button, Card, Badge, useToast } from "@repo/ui";
import { PageTitle } from "@/components/domain";
import { useStore, type FlagKey } from "@/lib/store";

export default function Page() {
  const s = useStore();
  const toast = useToast();
  const tiles: { flag: FlagKey; href: string; title: string; body: string; icon: typeof Mic; phase: string }[] = [
    { flag: "phase3.ielts", href: "/prep/ielts", title: "IELTS", body: "Drills, sectional tests and full mocks with AI band feedback for writing and speaking.", icon: BookOpenCheck, phase: "Phase 3" },
    { flag: "phase4.pte", href: "/prep/pte", title: "PTE Academic", body: "Every task type with real timings, AI scoring and full mock tests.", icon: Headphones, phase: "Phase 4" },
    { flag: "phase3.interview", href: "/interviews", title: "Interview practice", body: "Rehearse university, Pre-CAS and UKVI credibility interviews with an AI interviewer.", icon: Mic, phase: "Phase 3" },
  ];
  return (
    <div className="container-page">
      <PageTitle title="Prepare" sub="Get ready for English tests and interviews." />
      <div className="grid gap-3 md:grid-cols-3">
        {tiles.map((t) => (
          <Card key={t.href} className="flex flex-col gap-3 p-5">
            <t.icon className="size-8 text-primary" />
            <h2 className="text-lg font-semibold">{t.title}</h2>
            <p className="flex-1 text-sm text-muted">{t.body}</p>
            {s.flags[t.flag] ? <Button asChild><Link href={t.href}>Start</Link></Button>
              : <div className="flex items-center justify-between"><Badge icon={false}>Coming soon · {t.phase}</Badge><Button variant="secondary" size="sm" onClick={() => toast({ title: "We'll let you know when it's ready" })}><BellRing /> Notify me</Button></div>}
          </Card>
        ))}
      </div>
    </div>
  );
}
