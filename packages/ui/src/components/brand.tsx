import * as React from "react";
import { Mic } from "lucide-react";
import { cn } from "../lib/cn";

/** The product mark, the same in all three apps: an ink tile with the microphone drawn in highlighter yellow. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-[10px] bg-[#0e1736] text-highlight ring-1 ring-inset ring-white/10", className)}>
      <Mic className="size-4" strokeWidth={2.5} />
    </span>
  );
}

/** Mark plus wordmark. `suffix` names the app ("admin", "partner") in quiet text. */
export function BrandWordmark({ suffix, className }: { suffix?: React.ReactNode; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      <span className="font-display text-lg font-semibold tracking-tight">InterviewReady</span>
      {suffix && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">{suffix}</span>}
    </span>
  );
}

/**
 * Sign-in frame shared by all three apps: an ink panel that says what this app is for, beside the form.
 * `inset` sits inside a page that already has a header (student portal); otherwise it fills the screen.
 */
export function AuthFrame({ statement, detail, suffix, inset, children }: {
  statement: React.ReactNode; detail?: React.ReactNode; suffix?: React.ReactNode; inset?: boolean; children: React.ReactNode;
}) {
  return (
    <div className={cn("grid w-full lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]", inset ? "gap-6 lg:gap-12" : "min-h-dvh")}>
      <aside className={cn("dark relative hidden flex-col justify-between gap-10 overflow-hidden bg-[#0e1736] p-10 text-text lg:flex", inset && "rounded-[28px]")}>
        <span className="text-white"><BrandWordmark suffix={suffix} /></span>
        <div className="flex max-w-md flex-col gap-5">
          <p className="font-display text-4xl font-semibold leading-[1.1] tracking-tight text-white">{statement}</p>
          {detail && <div className="text-lg text-white/70">{detail}</div>}
        </div>
        <p className="text-xs text-white/50">Independent practice platform. Not affiliated with any UK university, UKVI or the Home Office.</p>
      </aside>
      <div className={cn("flex items-center justify-center", inset ? "py-2" : "p-6 sm:p-10")}>
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
