import { Mic } from "lucide-react";
import { Mark } from "@repo/ui";
import { ReportPreview } from "@/components/report-preview";
import { Waveform } from "@/components/home/motion";

const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` });

/**
 * Landing hero image, built in code from the product's own world: the transcript of an answer (behind), the report
 * that quotes it back (front), and three live signals from the interview room. Sample content, labelled as such
 * by the report preview's caption.
 */
export function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[32rem] pt-6 lg:max-w-none lg:pl-10">
      {/* Behind: the answer as the transcript recorded it, tilted like a page on a desk. */}
      <div aria-hidden className="enter absolute -left-2 -top-2 hidden w-[72%] sm:block lg:-left-6" style={d(150)}>
        <div className="-rotate-[6deg] rounded-[20px] border border-border bg-bg p-5 shadow-raised">
          <p className="text-xs text-muted">Transcript · Question 2 of 8</p>
          <p className="mt-3 text-sm font-medium">How will you pay for your first year?</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            My father is sponsoring me. The tuition is <Mark className="mark-draw text-sm" >around £15,000</Mark> and we have savings for my living costs.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <span className="h-2 w-full rounded-full bg-surface-2" />
            <span className="h-2 w-4/5 rounded-full bg-surface-2" />
            <span className="h-2 w-3/5 rounded-full bg-surface-2" />
          </div>
        </div>
      </div>

      {/* Front: the report that quotes it back. */}
      <div className="enter relative sm:ml-auto sm:mt-16 sm:w-[88%]" style={d(300)}>
        <ReportPreview animate />
      </div>

      {/* Live signals from the interview room. */}
      <div aria-hidden className="enter absolute right-0 top-0 hidden sm:block lg:-right-4" style={d(700)}>
        <div className="float flex items-center gap-2 rounded-full border border-border bg-bg px-3.5 py-2 text-sm font-medium shadow-raised">
          <span className="rec-dot size-2.5 rounded-full bg-danger" />
          Recording <span className="tabular-nums text-muted">01:42</span>
        </div>
      </div>
      <div aria-hidden className="enter absolute -left-4 bottom-28 hidden sm:block lg:-left-2" style={d(900)}>
        <div className="float flex items-center gap-3 rounded-[16px] border border-border bg-bg px-4 py-3 shadow-raised" style={d(-2500)}>
          <span className="grid size-9 place-items-center rounded-full bg-primary text-primary-fg"><Mic className="size-4" /></span>
          <Waveform bars={11} />
        </div>
      </div>
    </div>
  );
}
