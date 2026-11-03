"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { X, Check, Loader2 } from "lucide-react";
import { Button, Dialog, DialogContent, cn } from "@repo/ui";

/** Distraction-free exam header: section, timer (amber ≤5 min, red ≤1 min), autosave indicator, guarded exit (10 §6.12). */
export function TestHeader({ section, seconds, saving, onTimeUp, exitTo = "/prep/ielts" }: { section: string; seconds: number; saving?: boolean; onTimeUp?: () => void; exitTo?: string }) {
  const router = useRouter();
  const [left, setLeft] = React.useState(seconds);
  const [confirm, setConfirm] = React.useState(false);
  React.useEffect(() => { const t = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000); return () => clearInterval(t); }, []);
  React.useEffect(() => { if (left === 0) onTimeUp?.(); }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  const announce = left === 300 ? "5 minutes left" : left === 60 ? "1 minute left" : "";
  return (
    <div className="sticky top-16 z-30 border-b border-border bg-bg">
      <div className="container-page flex h-14 items-center gap-3">
        <button onClick={() => setConfirm(true)} className="grid size-10 place-items-center rounded-md hover:bg-surface" aria-label="Exit test"><X className="size-5" /></button>
        <span className="flex-1 truncate font-medium">{section}</span>
        <span className="flex items-center gap-1 text-xs text-muted" aria-live="polite">{saving ? <><Loader2 className="size-3.5 animate-spin" />Saving</> : <><Check className="size-3.5" />Saved</>}</span>
        <span className={cn("rounded-md px-2 py-1 font-mono text-lg font-semibold tabular-nums", left <= 60 ? "bg-danger-soft text-danger" : left <= 300 ? "bg-warning-soft text-warning" : "bg-surface")} role="timer" aria-label={`Time left ${mm}`}>{mm}</span>
        <span className="sr-only" aria-live="assertive">{announce}</span>
      </div>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent title="Leave this test?" description="Your answers are saved. The timer keeps running on the server for full mocks.">
          <div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setConfirm(false)}>Keep going</Button><Button variant="destructive" className="flex-1" onClick={() => router.push(exitTo)}>Leave</Button></div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function Evaluating({ label = "Evaluating your answer", steps }: { label?: string; steps: string[] }) {
  const [i, setI] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => setI((x) => Math.min(steps.length - 1, x + 1)), 650); return () => clearInterval(t); }, [steps.length]);
  return (
    <div className="flex flex-col items-center gap-4 py-20 text-center" aria-live="polite">
      <Loader2 className="size-10 animate-spin text-ai" />
      <p className="text-lg font-semibold">{label}</p>
      <ul className="flex flex-col gap-1 text-sm text-muted">{steps.map((s, k) => <li key={s} className={cn(k <= i ? "text-text" : "opacity-40")}>{k < i ? "✓" : k === i ? "…" : "·"} {s}</li>)}</ul>
    </div>
  );
}
