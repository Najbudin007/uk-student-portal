"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Send, Wifi, Captions, PhoneOff, Loader2 } from "lucide-react";
import { Button, Dialog, DialogContent, Switch, Textarea, Badge, cn } from "@repo/ui";
import { FlagGate } from "@/components/domain";
import { answer, evaluate, startInterview, INTERVIEW_TYPES, type InterviewContext, type SessionState } from "@/lib/mock-ai/interview";
import { streamText } from "@/lib/mock-ai/client";
import { Evaluating } from "@/components/test-player";

export default function Page() { return <FlagGate flag="phase3.interview" title="Interview practice"><Live /></FlagGate>; }

function Avatar({ speaking }: { speaking: boolean }) {
  return (
    <div className="relative grid size-28 place-items-center" aria-hidden>
      <span className={cn("absolute inset-0 rounded-full bg-ai/20", speaking && "animate-ping")} />
      <span className="relative grid size-24 place-items-center rounded-full bg-gradient-to-br from-ai to-primary text-3xl font-semibold text-white">AI</span>
    </div>
  );
}

function Live() {
  const router = useRouter();
  const [s, setS] = React.useState<SessionState | null>(null);
  const [shown, setShown] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [thinking, setThinking] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [transcript, setTranscript] = React.useState(true);
  const [elapsed, setElapsed] = React.useState(0);
  const [endOpen, setEndOpen] = React.useState(false);
  const [evaluating, setEvaluating] = React.useState(false);
  const bottom = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    let ctx: InterviewContext | null = null;
    try { ctx = JSON.parse(sessionStorage.getItem("ir-interview-ctx") ?? "null"); } catch { /* ignore */ }
    if (!ctx) { router.replace("/interviews/new"); return; }
    setS(startInterview(ctx));
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [router]);

  const last = s?.turns.at(-1);
  React.useEffect(() => {
    if (!last || last.role !== "interviewer") return;
    let live = true;
    setStreaming(true);
    (async () => { for await (const chunk of streamText(last.text)) { if (!live) return; setShown(chunk); } setShown(last.text); setStreaming(false); })();
    return () => { live = false; };
  }, [last]);
  React.useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [s?.turns.length, shown]);

  const send = async () => {
    if (!s || !draft.trim()) return;
    const text = draft.trim();
    setDraft("");
    setS({ ...s, turns: [...s.turns, { role: "student", text, at: Date.now() }] });
    setThinking(true);
    const next = await answer(s, text);
    setThinking(false);
    setS(next);
  };
  const finish = async () => {
    if (!s) return;
    setEvaluating(true);
    const report = await evaluate(s);
    try { sessionStorage.setItem("ir-interview-report", JSON.stringify(report)); } catch { /* ignore */ }
    router.push("/interviews/latest/report");
  };

  if (evaluating) return <Evaluating label="Preparing your report" steps={["Checking answers against your course facts", "Looking for inconsistencies", "Scoring each criterion", "Writing model answers"]} />;
  if (!s) return <div className="container-page py-16" />;
  const type = INTERVIEW_TYPES.find((t) => t.code === s.ctx.type)!;
  const yourTurn = !streaming && !thinking && !s.done;
  const mm = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;
  const qn = Math.min(s.cursor + 1, s.plan.length);

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
      <div className="border-b border-border">
        <div className="container-page flex h-14 items-center gap-3 text-sm">
          <span className="flex-1 truncate font-medium">{type.name}</span>
          <span className="hidden items-center gap-1 text-success sm:flex"><Wifi className="size-4" />Good connection</span>
          <span className="tabular-nums text-muted">Q{qn}/{s.plan.length} · {mm}</span>
          <Button variant="destructive" size="sm" onClick={() => setEndOpen(true)}><PhoneOff /> End</Button>
        </div>
      </div>
      <div className="container-page grid flex-1 gap-6 py-6 lg:grid-cols-[1fr_380px]">
        <section className="flex flex-col items-center gap-6 text-center">
          <Avatar speaking={streaming} />
          <p className="min-h-24 max-w-2xl text-xl font-medium leading-relaxed sm:text-2xl" aria-live="polite">{shown}</p>
          {thinking && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" />Interviewer is thinking…</p>}
          {yourTurn && <Badge tone="primary" icon={false}>Your turn</Badge>}
          {s.done ? (
            <Button size="lg" onClick={finish}>See my report</Button>
          ) : (
            <form className="flex w-full max-w-2xl flex-col gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <label htmlFor="ans" className="sr-only">Your answer</label>
              <Textarea id="ans" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={!yourTurn} placeholder={s.ctx.mode === "voice" ? "Speak your answer (prototype: type it here)…" : "Type your answer…"}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} className="min-h-24" />
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Try giving a wrong tuition figure, naming a different sponsor, or saying you want to settle in the UK — the interviewer will follow up.</span>
                <Button type="submit" size="sm" disabled={!yourTurn || !draft.trim()}><Send /> Send</Button>
              </div>
            </form>
          )}
        </section>
        <aside className={cn("flex flex-col rounded-[12px] border border-border", !transcript && "lg:self-start")}>
          <label className="flex items-center justify-between border-b border-border p-3 text-sm font-medium"><span className="flex items-center gap-2"><Captions className="size-4" />Live transcript</span><Switch checked={transcript} onCheckedChange={setTranscript} /></label>
          {transcript && (
            <ol className="flex max-h-[55dvh] flex-col gap-3 overflow-y-auto p-3 text-sm">
              {s.turns.map((t, i) => (
                <li key={i} className={cn("rounded-[10px] p-2.5", t.role === "interviewer" ? "bg-ai-soft/60" : "ml-6 bg-surface")}>
                  <p className="mb-0.5 text-xs font-semibold text-muted">{t.role === "interviewer" ? (t.is_follow_up ? "Interviewer · follow-up" : "Interviewer") : "You"}</p>
                  {i === s.turns.length - 1 && t.role === "interviewer" ? shown : t.text}
                </li>
              ))}
              <div ref={bottom} />
            </ol>
          )}
        </aside>
      </div>
      <Dialog open={endOpen} onOpenChange={setEndOpen}>
        <DialogContent title="End the interview?" description={s.turns.filter((t) => t.role === "student").length >= 3 ? "You've answered enough questions for a partial report." : "Answer at least 3 questions to get a report."}>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setEndOpen(false)}>Keep going</Button>
            <Button className="flex-1" onClick={() => (s.turns.filter((t) => t.role === "student").length >= 3 ? finish() : router.push("/interviews"))}>{s.turns.filter((t) => t.role === "student").length >= 3 ? "End and get report" : "Leave"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
