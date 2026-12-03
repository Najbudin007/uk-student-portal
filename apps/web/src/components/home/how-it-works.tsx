import { Camera, Check, Mic } from "lucide-react";
import { cn } from "@repo/ui";
import { InView, Waveform } from "@/components/home/motion";

const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` });

/** Each step shows a small working scene of that step; they play in sequence as the section scrolls into view. */
const STEPS = [
  { t: "Add your application", d: "University, course, fees and sponsor. Your answers are checked against them.", Scene: ApplicationScene },
  { t: "Check camera and mic", d: "A quick test, then the rules: no notes, no retakes, a timer on each answer.", Scene: DeviceScene },
  { t: "Answer out loud", d: "Questions are read aloud and shown on screen. You answer on camera.", Scene: AnswerScene },
  { t: "Read your report", d: "A score for each criterion, backed by quotes from your answers, plus red flags and what to fix.", Scene: ReportScene },
];
const STEP_GAP = 350;

export function HowItWorks() {
  return (
    <section className="relative isolate overflow-hidden border-y border-border bg-surface">
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(var(--border)_1.2px,transparent_1.2px)] [background-size:24px_24px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
      <InView className="container-page py-16 sm:py-24">
        <div className="mb-12 flex max-w-2xl flex-col gap-3">
          <h2 className="reveal text-3xl font-semibold sm:text-4xl">How it works</h2>
          <p className="reveal text-lg text-muted" style={d(100)}>Four steps, about 20 minutes for a full interview.</p>
        </div>

        {/* Progress rail: each segment fills as its step plays. */}
        <div aria-hidden className="mb-6 hidden grid-cols-4 gap-6 lg:grid">
          {STEPS.map((s, i) => (
            <div key={s.t} className="flex items-center gap-3">
              <span className="reveal-pop grid size-10 shrink-0 place-items-center rounded-full bg-primary font-display text-base font-semibold text-primary-fg shadow-card" style={d(200 + i * STEP_GAP)}>{i + 1}</span>
              {i < STEPS.length - 1 && (
                <span className="relative h-0.5 flex-1 overflow-hidden rounded-full bg-border">
                  <span className="reveal-grow absolute inset-0 bg-primary" style={d(350 + i * STEP_GAP)} />
                </span>
              )}
            </div>
          ))}
        </div>

        <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {STEPS.map(({ t, d: desc, Scene }, i) => (
            <li key={t} className="reveal group flex flex-col gap-4 rounded-[24px] border border-border bg-bg p-4 shadow-card transition-[box-shadow,transform] duration-200 ease-out hover:-translate-y-1 hover:shadow-raised" style={d(250 + i * STEP_GAP)}>
              <div className="relative h-44 overflow-hidden rounded-[18px] bg-surface">
                <Scene base={450 + i * STEP_GAP} />
              </div>
              <div className="flex flex-col gap-2 px-2 pb-2">
                <span className="flex items-center gap-2 lg:hidden"><span className="grid size-7 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-fg">{i + 1}</span></span>
                <h3 className="text-lg font-semibold">{t}</h3>
                <p className="text-sm text-muted">{desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </InView>
    </section>
  );
}

/** A form filling itself in, then a tick. */
function ApplicationScene({ base }: { base: number }) {
  const rows = [["Course", "MSc Finance"], ["Tuition", "£17,500"], ["Sponsor", "Father"]];
  return (
    <div className="absolute inset-4 flex flex-col gap-2 rounded-[14px] bg-bg p-3 shadow-card">
      {rows.map(([k, v], i) => (
        <div key={k} className="reveal flex items-center justify-between gap-2 rounded-[10px] border border-border px-3 py-1.5 text-xs" style={d(base + 150 + i * 220)}>
          <span className="text-muted">{k}</span><span className="truncate font-medium">{v}</span>
        </div>
      ))}
      <span className="reveal-pop absolute -bottom-2 -right-2 grid size-9 place-items-center rounded-full bg-success text-white shadow-raised" style={d(base + 900)}><Check className="size-5" strokeWidth={3} /></span>
    </div>
  );
}

/** A camera frame with a live mic level, then both checks pass. */
function DeviceScene({ base }: { base: number }) {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="relative grid size-28 place-items-end overflow-hidden rounded-[20px] bg-[#0e1736]">
        <span className="absolute left-1/2 top-6 size-9 -translate-x-1/2 rounded-full bg-white/80" />
        <span className="mx-auto h-11 w-20 rounded-t-full bg-white/60" />
        {["left-2 top-2 border-l-2 border-t-2", "right-2 top-2 border-r-2 border-t-2", "left-2 bottom-2 border-b-2 border-l-2", "right-2 bottom-2 border-b-2 border-r-2"].map((c) => (
          <span key={c} className={cn("absolute size-4 rounded-[3px] border-highlight", c)} />
        ))}
      </div>
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
        <span className="reveal-pop flex items-center gap-1.5 rounded-full bg-bg px-2.5 py-1 text-xs font-medium shadow-card" style={d(base + 300)}><Camera className="size-3.5 text-success" />Camera</span>
        <span className="flex items-center gap-2 rounded-full bg-bg px-2.5 py-1 shadow-card"><Mic className="size-3.5 text-success" /><Waveform bars={6} className="h-4" barClassName="bg-success" /></span>
      </div>
    </div>
  );
}

/** The question on screen, the think-time ring running, the answer being recorded. */
function AnswerScene({ base }: { base: number }) {
  return (
    <div className="absolute inset-4 flex flex-col justify-between">
      <div className="reveal rounded-[14px] rounded-bl-[4px] bg-bg p-3 text-sm font-medium shadow-card" style={d(base + 150)}>Why did you choose this course?</div>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 rounded-full bg-bg px-3 py-1.5 text-xs font-medium shadow-card"><span className="rec-dot size-2 rounded-full bg-danger" />Answering</span>
        <svg viewBox="0 0 44 44" className="size-11 -rotate-90 rounded-full bg-bg shadow-card" aria-hidden>
          <circle cx="22" cy="22" r="18" fill="none" stroke="var(--surface-2)" strokeWidth="4" />
          <circle className="countdown" cx="22" cy="22" r="18" fill="none" stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" strokeDasharray="113" />
        </svg>
      </div>
      <Waveform bars={22} className="h-8 justify-between" />
    </div>
  );
}

/** Scores growing to their values against the 75 line, and the quote that cost points being marked. */
function ReportScene({ base }: { base: number }) {
  const bars = [["Relevance", 82, "bg-success"], ["Knowledge", 64, "bg-warning"], ["Consistency", 52, "bg-danger"]] as const;
  return (
    <div className="absolute inset-4 flex flex-col gap-2 rounded-[14px] bg-bg p-3 shadow-card">
      {bars.map(([k, v, c], i) => (
        <div key={k} className="flex flex-col gap-1">
          <span className="flex justify-between text-[11px]"><span className="text-muted">{k}</span><span className="font-medium tabular-nums">{v}</span></span>
          <span className="relative h-1.5 rounded-full bg-surface-2">
            <span className={cn("reveal-grow absolute inset-y-0 left-0 rounded-full", c)} style={{ width: `${v}%`, ...d(base + 150 + i * 150) }} />
            <span className="absolute -top-0.5 left-[75%] h-2.5 w-px bg-text/40" />
          </span>
        </div>
      ))}
      <p className="mt-auto pt-1 text-xs leading-6 text-muted"><mark className="mark reveal-mark" style={d(base + 800)}>“around £15,000”</mark></p>
    </div>
  );
}
