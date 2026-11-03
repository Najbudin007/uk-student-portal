"use client";
import { Badge, Card, SectionHeading, ScoreBar } from "@repo/ui";
import { FlagGate, PageTitle } from "@/components/domain";

const TASKS = {
  "Speaking & Writing": ["Read Aloud", "Repeat Sentence", "Describe Image", "Re-tell Lecture", "Answer Short Question", "Summarize Group Discussion", "Respond to a Situation", "Summarize Written Text", "Write Essay"],
  Reading: ["Reading & Writing: Fill in the Blanks", "Multiple Choice (single)", "Multiple Choice (multiple)", "Re-order Paragraphs", "Fill in the Blanks"],
  Listening: ["Summarize Spoken Text", "Multiple Choice", "Fill in the Blanks", "Highlight Correct Summary", "Select Missing Word", "Highlight Incorrect Words", "Write from Dictation"],
};

export default function Page() {
  return (
    <FlagGate flag="phase4.pte" title="PTE practice">
      <div className="container-page flex flex-col gap-8 pb-10">
        <PageTitle title="PTE Academic practice" sub="Every task type, with timings that mirror the real test." />
        <Card className="grid gap-4 p-5 md:grid-cols-[180px_1fr]">
          <div className="text-center"><p className="text-xs text-muted">Estimated overall</p><p className="text-5xl font-semibold">56</p><Badge tone="ai" className="mt-1">AI estimate</Badge><p className="mt-1 text-xs text-muted">Target 58 (from shortlist)</p></div>
          <div className="flex flex-col gap-3">{[["Listening", 61], ["Reading", 57], ["Speaking", 58], ["Writing", 49]].map(([k, v]) => <ScoreBar key={k} label={k as string} value={v as number} max={90} target={51} />)}</div>
        </Card>
        <Card className="border-ai/30 bg-ai-soft/50 p-4 text-sm"><p className="font-semibold text-ai">Biggest gains for Writing</p><p>Write from Dictation and Summarize Written Text contribute most to your Writing score. Two 10-minute drills a day are the fastest route to 51+.</p></Card>
        {Object.entries(TASKS).map(([group, list]) => (
          <section key={group}>
            <SectionHeading title={group} />
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{list.map((t) => <li key={t}><Card className="flex items-center justify-between p-3 text-sm"><span>{t}</span><Badge icon={false}>Prototype</Badge></Card></li>)}</ul>
          </section>
        ))}
        <p className="text-xs text-muted">Estimated scores are not official PTE results. The task list is data, so format updates won't need a release.</p>
      </div>
    </FlagGate>
  );
}
