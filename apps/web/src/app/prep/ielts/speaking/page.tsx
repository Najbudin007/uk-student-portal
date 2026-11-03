"use client";
import * as React from "react";
import Link from "next/link";
import { Mic, Square, CheckCircle2 } from "lucide-react";
import { AIGuidanceCard, Badge, Button, Card, ScoreBar, DisclaimerNote, cn } from "@repo/ui";
import { FlagGate } from "@/components/domain";
import { Evaluating } from "@/components/test-player";
import { SPEAKING_PART2 } from "@/lib/mock-ai/ielts";
import { sleep } from "@/lib/mock-ai/client";

export default function Page() { return <FlagGate flag="phase3.ielts" title="IELTS practice"><Speaking /></FlagGate>; }

function Waveform({ live }: { live: boolean }) {
  return <div className="flex h-12 items-center justify-center gap-1" aria-hidden>{Array.from({ length: 32 }).map((_, i) => <span key={i} className={cn("w-1 rounded-full bg-primary", live ? "animate-pulse" : "opacity-30")} style={{ height: `${live ? 20 + ((i * 37) % 70) : 10}%`, animationDelay: `${(i % 8) * 90}ms` }} />)}</div>;
}

function Speaking() {
  const [phase, setPhase] = React.useState<"check" | "prep" | "speak" | "eval" | "done">("check");
  const [t, setT] = React.useState(0);
  React.useEffect(() => {
    if (phase !== "prep" && phase !== "speak") return;
    // Prototype runs the 1-minute prep and 2-minute talk at 6× speed.
    const total = phase === "prep" ? 10 : 20;
    setT(total);
    const id = setInterval(() => setT((x) => { if (x <= 1) { clearInterval(id); if (phase === "prep") setPhase("speak"); else finish(); return 0; } return x - 1; }), 1000);
    return () => clearInterval(id);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = async () => { setPhase("eval"); await sleep(2600); setPhase("done"); };
  const r = SPEAKING_PART2.result;

  if (phase === "eval") return <Evaluating label="Evaluating your speaking" steps={["Transcribing your answer", "Measuring fluency and pauses", "Checking pronunciation", "Scoring with the speaking rubric"]} />;
  return (
    <div className="container-page max-w-3xl py-6">
      <p className="text-sm text-muted">Speaking · Part 2</p>
      <h1 className="mb-4 text-2xl font-semibold">Long turn</h1>
      {phase === "check" && (
        <Card className="flex flex-col items-center gap-4 p-6 text-center">
          <Mic className="size-10 text-primary" />
          <p className="font-semibold">Microphone check</p>
          <Waveform live />
          <p className="flex items-center gap-1 text-sm text-success"><CheckCircle2 className="size-4" />We can hear you clearly (simulated)</p>
          <p className="text-sm text-muted">You'll get 1 minute to prepare, then speak for up to 2 minutes. You can't re-record, just like the real test.</p>
          <Button onClick={() => setPhase("prep")}>Start</Button>
        </Card>
      )}
      {(phase === "prep" || phase === "speak") && (
        <Card className="flex flex-col gap-4 p-6">
          <div className="flex items-center justify-between"><Badge tone={phase === "speak" ? "disputed" : "primary"} icon={false}>{phase === "prep" ? "Preparation" : "● Recording"}</Badge><span className="font-mono text-2xl font-semibold tabular-nums" role="timer">{t}s</span></div>
          <div className="rounded-[12px] bg-surface p-4">
            <p className="font-semibold">{SPEAKING_PART2.cue}</p>
            <p className="mt-2 text-sm">You should say:</p>
            <ul className="list-disc pl-5 text-sm">{SPEAKING_PART2.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
          {phase === "speak" ? <><Waveform live /><Button variant="destructive" onClick={finish}><Square /> Stop and submit</Button></> : <p className="text-sm text-muted">Make notes if you like. Recording starts automatically.</p>}
          <p className="text-xs text-muted">Prototype: timers run at 6× speed and audio is simulated.</p>
        </Card>
      )}
      {phase === "done" && (
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4 p-5 sm:flex-row">
            <div className="text-center sm:w-36"><p className="text-xs text-muted">Estimated band</p><p className="text-5xl font-semibold">{r.overall.toFixed(1)}</p><Badge tone="ai" className="mt-1">AI estimate</Badge></div>
            <div className="flex flex-1 flex-col gap-3">{r.criteria.map((c) => <ScoreBar key={c.key} label={c.label} value={c.band} max={9} display={c.band.toFixed(1)} />)}</div>
          </Card>
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {[["Speaking rate", `${r.metrics.words_per_minute} wpm`], ["Filler words", `${Math.round(r.metrics.filler_ratio * 100)}%`], ["Longest pause", `${r.metrics.longest_pause_s}s`], ["Duration", `${r.metrics.duration_s}s of 120s`]].map(([k, v]) => <Card key={k} className="p-3"><p className="text-xs text-muted">{k}</p><p className="font-semibold">{v}</p></Card>)}
          </div>
          <AIGuidanceCard title="Feedback"><p className="mb-2 font-medium">{r.note}</p><ul className="flex flex-col gap-2">{r.criteria.map((c) => <li key={c.key}><b>{c.label}:</b> {c.comment}</li>)}</ul></AIGuidanceCard>
          <Card className="p-4"><p className="mb-1 text-sm font-semibold">Transcript</p><p className="text-sm leading-relaxed text-muted">{SPEAKING_PART2.transcript}</p></Card>
          <div className="flex gap-2"><Button asChild variant="secondary"><Link href="/prep/ielts">Back to IELTS</Link></Button><Button onClick={() => setPhase("check")}>Try another cue card</Button></div>
          <DisclaimerNote>Estimated band, not an official IELTS score.</DisclaimerNote>
        </div>
      )}
    </div>
  );
}
