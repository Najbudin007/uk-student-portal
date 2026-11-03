"use client";
import * as React from "react";
import { Button, Textarea } from "@repo/ui";
import { FlagGate } from "@/components/domain";
import { TestHeader, Evaluating } from "@/components/test-player";
import { WritingResultView } from "@/components/writing-result";
import { evaluateWriting, SAMPLE_ESSAY, WRITING_TASK_2, type WritingResult } from "@/lib/mock-ai/ielts";

const KEY = "ir-writing-draft";

export default function Page() { return <FlagGate flag="phase3.ielts" title="IELTS practice"><Writing /></FlagGate>; }

function Writing() {
  const [text, setText] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [phase, setPhase] = React.useState<"write" | "eval" | "done">("write");
  const [result, setResult] = React.useState<WritingResult | null>(null);
  React.useEffect(() => { try { setText(localStorage.getItem(KEY) ?? ""); } catch { /* ignore */ } }, []);
  React.useEffect(() => {
    if (phase !== "write") return;
    setSaving(true);
    const t = setTimeout(() => { try { localStorage.setItem(KEY, text); } catch { /* ignore */ } setSaving(false); }, 800);
    return () => clearTimeout(t);
  }, [text, phase]);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const submit = async () => {
    setPhase("eval");
    const r = await evaluateWriting(text);
    setResult(r);
    try { sessionStorage.setItem("ir-writing-last", JSON.stringify({ r, text })); localStorage.removeItem(KEY); } catch { /* ignore */ }
    setPhase("done");
  };

  if (phase === "eval") return <Evaluating steps={["Checking task response", "Analysing coherence and linking", "Reviewing vocabulary range", "Checking grammar", "Second independent evaluation", "Writing your feedback"]} />;
  if (phase === "done" && result) return <div className="container-page py-6"><h1 className="mb-4 text-2xl font-semibold">Writing Task 2 · Your feedback</h1><WritingResultView r={result} essay={text} prompt={WRITING_TASK_2.prompt} target={6.0} /></div>;

  return (
    <>
      <TestHeader section="Writing · Task 2" seconds={WRITING_TASK_2.minutes * 60} saving={saving} onTimeUp={submit} />
      <div className="container-page grid gap-6 py-6 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <p className="text-sm text-muted">You should spend about 40 minutes on this task. Write at least 250 words.</p>
          <div className="rounded-[12px] border border-border bg-surface p-4 leading-relaxed">{WRITING_TASK_2.prompt}</div>
          <p className="text-sm text-muted">Give reasons for your answer and include any relevant examples from your own knowledge or experience.</p>
          <div className="rounded-[12px] border border-dashed border-border p-3 text-xs text-muted">
            Prototype: write your own essay, or <button className="font-medium text-primary underline" onClick={() => setText(SAMPLE_ESSAY)}>insert a sample band-6 essay</button> to see detailed feedback.
          </div>
        </section>
        <section className="flex flex-col gap-2">
          <label htmlFor="essay" className="sr-only">Your essay</label>
          <Textarea id="essay" value={text} onChange={(e) => setText(e.target.value)} className="min-h-[50dvh] flex-1 text-base leading-relaxed" spellCheck={false} placeholder="Start writing…" />
          <div className="flex items-center justify-between">
            <span className={words < 250 ? "text-sm text-warning" : "text-sm text-success"} aria-live="polite">{words} words{words < 250 ? ` · ${250 - words} more to reach 250` : ""}</span>
            <Button onClick={submit} disabled={words < 20}>Submit for feedback</Button>
          </div>
        </section>
      </div>
    </>
  );
}
