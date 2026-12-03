import * as React from "react";
import { cn } from "../lib/cn";

/**
 * Title card for app screens in all three portals (docs/spec/10 §2.1): the dotted "assessor's notepad" texture with
 * soft primary and highlighter washes, a display title, an optional lead and actions. `meta` sits above the title
 * (breadcrumb or context line); `children` sit under the lead (facts, filters).
 */
export function PageHeader({ title, lead, actions, meta, children, className }: {
  title: React.ReactNode; lead?: React.ReactNode; actions?: React.ReactNode; meta?: React.ReactNode; children?: React.ReactNode; className?: string;
}) {
  return (
    <header className={cn("relative isolate overflow-hidden rounded-[24px] border border-border bg-surface px-6 py-7 sm:px-9 sm:py-9", className)}>
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(var(--border)_1.2px,transparent_1.2px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_70%_100%_at_85%_0%,black_10%,transparent_70%)]" />
      <div aria-hidden className="absolute -right-32 -top-40 -z-10 size-[28rem] rounded-full bg-[radial-gradient(closest-side,var(--primary-soft),transparent)]" />
      <div aria-hidden className="absolute -bottom-48 -left-24 -z-10 size-[22rem] rounded-full bg-[radial-gradient(closest-side,var(--highlight-soft),transparent)] opacity-60" />
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
        <div className="flex min-w-0 max-w-3xl flex-col gap-2">
          {meta && <div className="text-sm text-muted">{meta}</div>}
          <h1 className="text-3xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[2.6rem]">{title}</h1>
          {lead && <div className="text-muted sm:text-lg">{lead}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-6">{children}</div>}
    </header>
  );
}

/** Frame for a data table: rounded card, horizontal scroll on small screens, roomy cells. */
export function TableFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-[16px] border border-border bg-bg shadow-card [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3 [&_th]:text-left [&_th]:text-xs [&_table]:w-full [&_table]:text-sm", className)}>
      {children}
    </div>
  );
}
