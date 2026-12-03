import { cn } from "@repo/ui";

/** Header band for content pages: the hero's dotted notepad and soft washes behind a large title. */
export function PageHero({ title, lead, children, className }: { title: React.ReactNode; lead?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` });
  return (
    <header className={cn("relative isolate overflow-hidden border-b border-border", className)}>
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(var(--border)_1.2px,transparent_1.2px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_70%_90%_at_70%_30%,black_20%,transparent_75%)]" />
      <div aria-hidden className="absolute -right-48 -top-48 -z-10 size-[40rem] rounded-full bg-[radial-gradient(closest-side,var(--primary-soft),transparent)]" />
      <div aria-hidden className="absolute -bottom-64 left-[-10rem] -z-10 size-[30rem] rounded-full bg-[radial-gradient(closest-side,var(--highlight-soft),transparent)] opacity-70" />
      <div className="container-page flex flex-col gap-5 pb-12 pt-12 sm:pb-16 sm:pt-20">
        <h1 className="enter max-w-3xl text-4xl font-semibold leading-[1.05] tracking-[-0.03em] sm:text-6xl">{title}</h1>
        {lead && <p className="enter max-w-2xl text-lg text-muted sm:text-xl" style={d(100)}>{lead}</p>}
        {children && <div className="enter mt-2" style={d(200)}>{children}</div>}
      </div>
    </header>
  );
}

/** A small fact under a page title: the figure set large, the label quiet. */
export function HeroFact({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col rounded-[16px] border border-border bg-bg/80 px-4 py-3 shadow-card backdrop-blur">
      <span className="font-display text-2xl font-semibold tabular-nums">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </div>
  );
}
