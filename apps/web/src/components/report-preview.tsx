import { Quote } from "lucide-react";
import { AIBadge, Mark, cn } from "@repo/ui";
import { ReadinessPill, ReadyBar as Bar } from "@/components/interview/ui";
import { CountUp } from "@/components/home/motion";

/**
 * Landing hero: an example of the real report, built from the live rubric labels (ReferenceSeeder::rubric) and the
 * readiness bands. Marked as an example and as an AI estimate, so it never reads as a real result (rule 6), and the
 * feedback says what a strong answer covers instead of giving one (rule 13).
 */
const READY = 75; // READY_LINE in interview/ui
const criteria = [
  { label: "Consistency", score: 52 },
  { label: "Course and university knowledge", score: 64 },
  { label: "Relevance", score: 82 },
];

/** `animate`: the score counts up and the bars grow in on load (landing hero). */
export function ReportPreview({ className, animate }: { className?: string; animate?: boolean }) {
  return (
    <figure className={cn("flex flex-col gap-3", className)}>
      <div className="overflow-hidden rounded-[20px] border border-border bg-bg shadow-raised">
        <div className="flex items-start justify-between gap-4 border-b border-border p-5">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted">Example report</p>
            <p className="font-medium">Pre-CAS credibility interview</p>
          </div>
          <AIBadge>AI estimate</AIBadge>
        </div>

        <div className="flex flex-col gap-3 p-5">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-5xl font-semibold tracking-tight tabular-nums text-warning">{animate ? <CountUp value={68} delay={500} /> : 68}</span>
            <ReadinessPill readiness="borderline" />
          </div>
          <Bar value={68} growDelay={animate ? 500 : undefined} />
          <p className="text-xs text-muted tabular-nums">The line marks {READY}, interview-ready</p>
        </div>

        <ul className="flex flex-col gap-3 border-t border-border p-5">
          {criteria.map((c, i) => (
            <li key={c.label} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 text-sm">
              <span className="truncate">{c.label}</span>
              <span className="w-8 text-right font-medium tabular-nums">{c.score}</span>
              <Bar value={c.score} className="col-span-2" growDelay={animate ? 700 + i * 120 : undefined} />
            </li>
          ))}
        </ul>

        <div className="border-t border-border p-5">
          <div className="flex flex-col gap-2 rounded-[12px] border-l-4 border-l-danger bg-surface p-4">
            <p className="text-sm font-medium">Vague tuition figure</p>
            <p className="flex items-start gap-2 text-muted"><Quote className="mt-1 size-3.5 shrink-0" /><span><Mark draw>“It's around £15,000”</Mark>, but the offer letter says £17,500</span></p>
            <p className="text-sm"><span className="text-muted">A strong answer would cover: </span>the exact first-year fee and who is paying it</p>
          </div>
        </div>
      </div>
      <figcaption className="text-xs text-muted">Sample answers. Scores are practice estimates, not a prediction of any decision.</figcaption>
    </figure>
  );
}
