"use client";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { AIGuidanceCard, Badge, Button, Card, ProgressRing, ScoreBar, Banner, DisclaimerNote, Accordion, AccordionItem, cn } from "@repo/ui";
import { FlagGate } from "@/components/domain";
import { Evaluating } from "@/components/test-player";
import { demoReport, type InterviewReport } from "@/lib/mock-ai/interview";
import { COURSES } from "@/lib/mock/data";
import { useStore } from "@/lib/store";

export default function Page() { return <FlagGate flag="phase3.interview" title="Interview practice"><Report /></FlagGate>; }

function Report() {
  const { id } = useParams<{ id: string }>();
  const [r, setR] = React.useState<InterviewReport | null>(null);
  const booking = useStore().flags["phase4.booking"];
  React.useEffect(() => {
    if (id === "latest") { try { setR(JSON.parse(sessionStorage.getItem("ir-interview-report") ?? "null")); } catch { /* ignore */ } return; }
    const c = COURSES.find((x) => x.university_slug === "irwell-valley-university" && x.slug === "msc-computer-science")!;
    demoReport(c.id).then(setR);
  }, [id]);
  if (!r) return <Evaluating label="Loading report" steps={["Fetching evaluation"]} />;
  const tone = r.overall >= 75 ? "success" : r.overall >= 55 ? "primary" : "warning";
  return (
    <div className="container-page flex max-w-4xl flex-col gap-6 py-6">
      <div>
        <p className="text-sm text-muted">{r.type_name} · {r.course_title}, {r.university}</p>
        <h1 className="text-2xl font-semibold">Your interview report</h1>
      </div>
      <Card className="flex flex-col items-center gap-6 p-5 sm:flex-row">
        <div className="flex flex-col items-center gap-1"><ProgressRing value={r.overall} size={120} stroke={10} tone={tone} label={<span className="text-3xl">{r.overall}</span>} /><Badge tone="ai">AI practice score</Badge></div>
        <div className="flex w-full flex-1 flex-col gap-3">{r.criteria.map((c) => <ScoreBar key={c.key} label={`${c.label} (${Math.round(c.weight * 100)}%)`} value={c.score} max={100} target={70} />)}</div>
      </Card>
      {r.red_flags.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">Red flags to fix</h2>
          <ul className="flex flex-col gap-2">
            {r.red_flags.map((f, i) => (
              <li key={i}><Banner tone={f.severity === "high" ? "danger" : "warning"} action={<a href={`#turn-${f.turn_index}`} className="shrink-0 text-sm font-medium text-primary hover:underline">See moment</a>}>{f.text}</Banner></li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4 text-sm"><p className="mb-2 font-semibold text-success">Strengths</p><ul className="list-disc pl-4">{r.strengths.length ? r.strengths.map((x) => <li key={x}>{x}</li>) : <li>Keep practising — strengths show up here.</li>}</ul></Card>
        <Card className="p-4 text-sm"><p className="mb-2 font-semibold text-warning">To improve</p><ul className="list-disc pl-4">{r.improvements.map((x) => <li key={x}>{x}</li>)}</ul></Card>
      </div>
      {r.model_answers.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">Model answers for your weaker questions</h2>
          <div className="flex flex-col gap-3">
            {r.model_answers.map((m, i) => (
              <Card key={i} className="flex flex-col gap-2 p-4 text-sm">
                <p className="font-medium">{m.question}</p>
                <p className="text-muted"><b>You said:</b> {m.yours}</p>
                <AIGuidanceCard title="Stronger answer">{m.model}</AIGuidanceCard>
              </Card>
            ))}
          </div>
        </section>
      )}
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        {[["Answers", r.metrics.answers], ["Avg. words", r.metrics.avg_words], ["Follow-ups", r.metrics.follow_ups], ["Filler words", `${Math.round(r.metrics.filler_ratio * 100)}%`]].map(([k, v]) => <Card key={k} className="p-3"><p className="text-xs text-muted">{k}</p><p className="font-semibold">{v}</p></Card>)}
      </div>
      <Accordion type="single" collapsible>
        <AccordionItem value="t" title="Full transcript">
          <ol className="flex flex-col gap-2 text-sm">
            {r.transcript.map((t, i) => (
              <li key={i} id={`turn-${i}`} className={cn("scroll-mt-24 rounded-[10px] p-2.5", t.role === "interviewer" ? "bg-ai-soft/60" : "ml-6 bg-surface", r.red_flags.some((f) => f.turn_index === i) && "ring-2 ring-danger")}>
                <p className="mb-0.5 text-xs font-semibold text-muted">{t.role === "interviewer" ? "Interviewer" : "You"}{r.red_flags.some((f) => f.turn_index === i) && <span className="ml-2 inline-flex items-center gap-1 text-danger"><AlertTriangle className="size-3" />flagged</span>}</p>{t.text}
              </li>
            ))}
          </ol>
        </AccordionItem>
      </Accordion>
      <div className="flex flex-wrap gap-2">
        <Button asChild><Link href="/interviews/new"><RotateCcw /> Retake</Link></Button>
        <Button asChild variant="secondary"><Link href="/prep/ielts/speaking">Practise speaking fluency</Link></Button>
        {booking && <Button asChild variant="secondary"><Link href="/counsellors?specialism=Pre-CAS">Book a mock with a counsellor</Link></Button>}
      </div>
      <DisclaimerNote>This is a practice score to help you prepare. It does not predict the result of a real university or UKVI interview.</DisclaimerNote>
    </div>
  );
}

