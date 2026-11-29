import { Lightbulb } from "lucide-react";
import { cn } from "@repo/ui";

/**
 * The highlighted preparation tip (docs/spec/12 §3.2; seeded as `preparation_tips.practise-out-loud`, is_highlighted).
 * Text matches the seed exactly. When the tips API lands (Phase 2) this reads from it instead.
 */
export const HIGHLIGHTED_TIP =
  "Practise answering these questions out loud in English. Ask a friend or family member to act as the interviewer. Keep your answers natural and honest.";

export function PracticeTip({ className }: { className?: string }) {
  return (
    <aside
      role="note"
      aria-label="Preparation tip"
      className={cn("flex gap-3 rounded-[14px] border-l-4 border-warning bg-warning-soft p-4 sm:p-5", className)}
    >
      <Lightbulb className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-warning">Tip</p>
        <p className="mt-1 text-base font-medium text-text">{HIGHLIGHTED_TIP}</p>
        <p className="mt-1 text-xs text-muted">From a university credibility-interview practice guide</p>
      </div>
    </aside>
  );
}
