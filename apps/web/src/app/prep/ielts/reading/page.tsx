"use client";
import * as React from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { Button, Card, Segmented, cn, Badge } from "@repo/ui";
import { FlagGate } from "@/components/domain";
import { TestHeader } from "@/components/test-player";
import { READING_DRILL } from "@/lib/mock-ai/ielts";

type A = "TRUE" | "FALSE" | "NOT GIVEN";
export default function Page() { return <FlagGate flag="phase3.ielts" title="IELTS practice"><Reading /></FlagGate>; }

function Reading() {
  const [ans, setAns] = React.useState<Record<number, A>>({});
  const [done, setDone] = React.useState(false);
  const score = READING_DRILL.questions.filter((q) => ans[q.id] === q.answer).length;
  return (
    <>
      {!done && <TestHeader section="Reading · True / False / Not Given" seconds={600} onTimeUp={() => setDone(true)} />}
      <div className="container-page grid gap-6 py-6 lg:grid-cols-2">
        <article className="rounded-[12px] border border-border p-4 leading-relaxed lg:sticky lg:top-36 lg:max-h-[70dvh] lg:overflow-y-auto">
          <h1 className="mb-2 text-lg font-semibold">{READING_DRILL.title}</h1>
          {READING_DRILL.passage.split("\n\n").map((p, i) => <p key={i} className="mb-3">{p}</p>)}
        </article>
        <section className="flex flex-col gap-3">
          {done && <Card className="p-4"><p className="text-2xl font-semibold">{score} / {READING_DRILL.questions.length} correct</p><p className="text-sm text-muted">Auto-marked. Full sectional tests convert raw scores to a band.</p></Card>}
          {READING_DRILL.questions.map((q) => {
            const right = done && ans[q.id] === q.answer;
            return (
              <Card key={q.id} className={cn("flex flex-col gap-2 p-4", done && (right ? "border-success/40" : "border-danger/40"))}>
                <p><b>{q.id}.</b> {q.text}</p>
                <Segmented label={`Question ${q.id}`} value={ans[q.id] ?? ("" as A)} onChange={(v) => !done && setAns({ ...ans, [q.id]: v })} options={(["TRUE", "FALSE", "NOT GIVEN"] as A[]).map((v) => ({ value: v, label: v }))} className="self-start" />
                {done && <p className={cn("flex items-start gap-1 text-sm", right ? "text-success" : "text-danger")}>{right ? <Check className="mt-0.5 size-4" /> : <X className="mt-0.5 size-4" />}<span>Answer: <b>{q.answer}</b>. <span className="text-muted">{q.why}</span></span></p>}
              </Card>
            );
          })}
          {!done ? <Button onClick={() => setDone(true)} disabled={Object.keys(ans).length < READING_DRILL.questions.length}>Check answers</Button>
            : <div className="flex gap-2"><Button asChild variant="secondary"><Link href="/prep/ielts">Back to IELTS</Link></Button><Button onClick={() => { setAns({}); setDone(false); }}>Try again</Button></div>}
          {done && <Badge tone="verified" className="self-start">Marked against the answer key</Badge>}
        </section>
      </div>
    </>
  );
}
