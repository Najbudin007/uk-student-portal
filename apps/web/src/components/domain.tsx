"use client";
import * as React from "react";
import Link from "next/link";
import { Heart, ExternalLink, Check, X, CircleHelp, MinusCircle, ChevronRight, ArrowRight, BellRing, Lock } from "lucide-react";
import { Badge, Button, cn, Tooltip, useToast, Checkbox, Card } from "@repo/ui";
import type { CourseSearchItem, EligibilityStatus, Provenance, University } from "@/lib/mock/types";
import { dateLong, durationText, ieltsText, intakeLabel, money, relativeDays, daysUntil, STUDY_MODE_LABEL } from "@/lib/format";
import { useStore, type FlagKey } from "@/lib/store";
import type { Eligibility } from "@/lib/eligibility";

export function UniLogo({ logo, name, size = 40 }: { logo: University["logo"]; name: string; size?: number }) {
  return (
    <span
      role="img"
      aria-label={`${name} logo`}
      className="grid shrink-0 place-items-center rounded-[8px] font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.36, background: `hsl(${logo.hue} 55% 38%)` }}
    >
      {logo.initials}
    </span>
  );
}

/** "Verified · 12 Oct 2026" / stale / disputed tag (rule 4, 10 §1.4). */
export function VerifiedTag({ status, verifiedAt, compact }: { status: Provenance["status"]; verifiedAt: string; compact?: boolean }) {
  if (status === "stale") return <Tooltip content={`Last verified ${dateLong(verifiedAt)}. May be out of date — check with the university.`}><span><Badge tone="stale">{compact ? "Check" : `May be out of date`}</Badge></span></Tooltip>;
  if (status === "disputed") return <Badge tone="disputed">Under review</Badge>;
  return (
    <Tooltip content={`Checked against the official university source on ${dateLong(verifiedAt)}`}>
      <span tabIndex={0}><Badge tone="verified">{compact ? "Verified" : `Verified ${dateLong(verifiedAt)}`}</Badge></span>
    </Tooltip>
  );
}

/** "Last verified {date} · Source ↗" line under every fact block (04 §4.3). */
export function FactMeta({ p, className }: { p: Provenance; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted", className)}>
      <VerifiedTag status={p.status} verifiedAt={p.verified_at} />
      <span>Last verified {dateLong(p.verified_at)}</span>
      <span aria-hidden>·</span>
      <a href={p.source_url} target="_blank" rel="noopener nofollow" className="inline-flex items-center gap-0.5 text-primary hover:underline">
        Source <ExternalLink className="size-3" />
      </a>
      {p.status === "stale" && <span className="w-full text-warning">May be out of date — check with the university.</span>}
      {p.status === "disputed" && <span className="w-full text-danger">Someone reported this may be wrong. We're checking it.</span>}
    </div>
  );
}

export function ShortlistButton({ courseId, label, variant = "icon", className }: { courseId: string; label: string; variant?: "icon" | "button"; className?: string }) {
  const s = useStore();
  const toast = useToast();
  const on = s.isShortlisted(courseId);
  const click = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    const r = s.toggleShortlist(courseId);
    if (r === "full") toast({ title: "Guest shortlists hold up to 20 courses. Sign in to save more." });
    else if (r === "added") toast({ title: s.user ? "Saved to shortlist" : "Saved on this device. Sign in to keep it everywhere.", action: { label: "Undo", onClick: () => s.toggleShortlist(courseId) } });
    else toast({ title: "Removed from shortlist", action: { label: "Undo", onClick: () => s.toggleShortlist(courseId) } });
  };
  if (variant === "button")
    return (
      <Button variant="secondary" onClick={click} aria-pressed={on} className={className}>
        <Heart className={cn(on && "fill-danger text-danger")} /> {on ? "Shortlisted" : "Shortlist"}
      </Button>
    );
  return (
    <button onClick={click} aria-pressed={on} aria-label={on ? `Remove ${label} from shortlist` : `Save ${label} to shortlist`}
      className={cn("grid size-11 place-items-center rounded-full hover:bg-surface", className)}>
      <Heart className={cn("size-5", on ? "fill-danger text-danger" : "text-muted")} />
    </button>
  );
}

export function CompareToggle({ courseId, className }: { courseId: string; className?: string }) {
  const s = useStore();
  const toast = useToast();
  const on = s.compare.includes(courseId);
  const id = `cmp-${courseId}`;
  return (
    <label htmlFor={id} className={cn("inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm", className)} onClick={(e) => e.stopPropagation()}>
      <Checkbox id={id} checked={on} onCheckedChange={() => { if (s.toggleCompare(courseId) === "full") toast({ title: "Compare holds up to 4 courses" }); }} />
      Compare
    </label>
  );
}

const STATUS_UI: Record<EligibilityStatus, { icon: React.ComponentType<{ className?: string }>; tone: string; label: string }> = {
  meets: { icon: Check, tone: "text-success", label: "Meets" },
  gap: { icon: X, tone: "text-warning", label: "Gap" },
  unknown: { icon: CircleHelp, tone: "text-muted", label: "Unknown" },
  not_provided: { icon: MinusCircle, tone: "text-muted", label: "Not provided" },
};

export function EnglishStatusLine({ status }: { status?: EligibilityStatus }) {
  if (!status) return null;
  const copy = { meets: "You meet English", gap: "English gap", unknown: "English req. not published", not_provided: "" }[status];
  const ui = STATUS_UI[status];
  return <span className={cn("inline-flex items-center gap-1 text-sm font-medium", ui.tone)}><ui.icon className="size-4" />{copy}</span>;
}

export function courseHref(item: Pick<CourseSearchItem, "university" | "course">) {
  return `/universities/${item.university.slug}/courses/${item.course.slug}`;
}

/** Search result card (10 §6.3). The five numbers students care about come first. */
export function CourseCard({ item, dense }: { item: CourseSearchItem; dense?: boolean }) {
  const title = `${item.course.award} ${item.course.title}`;
  return (
    <Card className="group relative flex flex-col gap-2 p-4 transition-colors hover:border-primary/40">
      <div className="flex items-start gap-3">
        <UniLogo logo={item.university.logo} name={item.university.name} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-muted">{item.university.name}</p>
          <h3 className="text-base font-semibold leading-snug">
            <Link href={courseHref(item)} className="after:absolute after:inset-0 hover:underline">{title}</Link>
          </h3>
        </div>
        <ShortlistButton courseId={item.course.id} label={title} className="relative z-10 -mr-2 -mt-2" />
      </div>
      <p className="text-sm text-muted">{item.location.city} · {durationText(item.course.duration_months)} · {STUDY_MODE_LABEL[item.course.study_mode]}</p>
      <dl className="grid grid-cols-3 gap-2 rounded-[8px] bg-surface p-2.5 text-sm [&>div]:min-w-0">
        <div><dt className="text-xs text-muted">Tuition</dt><dd className="font-semibold tabular-nums">{item.tuition ? `${money(item.tuition.amount_minor)}/yr` : "Not published"}</dd>{item.tuition && <dd className="text-xs text-muted">{item.tuition.academic_year}</dd>}</div>
        <div><dt className="text-xs text-muted">IELTS</dt><dd className="font-semibold tabular-nums">{item.english.ielts ? ieltsText(item.english.ielts.overall, null, item.english.ielts.min_component) : "—"}</dd>{item.english.general_guidance && <dd className="text-xs text-muted">General guidance only</dd>}</div>
        <div><dt className="text-xs text-muted">Next intake</dt><dd className="font-semibold">{item.intake ? intakeLabel(item.intake.month, item.intake.year, true) : "—"}</dd>
          {item.intake?.application_deadline && <dd className={cn("text-xs", daysUntil(item.intake.application_deadline) < 30 ? "text-warning" : "text-muted")}>Apply {relativeDays(item.intake.application_deadline)}</dd>}</div>
      </dl>
      {!dense && (
        <div className="flex flex-wrap items-center gap-1.5">
          {item.has_scholarship && <Badge tone="primary" icon={false}>Scholarship</Badge>}
          {item.accommodation.available && <Badge icon={false}>Accommodation{item.accommodation.from_weekly_minor ? ` from ${money(item.accommodation.from_weekly_minor)}/wk` : ""}</Badge>}
          {item.course.has_placement && <Badge icon={false}>Placement year</Badge>}
          {item.facts_verified ? <VerifiedTag status="verified" verifiedAt={item.oldest_verified_at} compact /> : <VerifiedTag status="stale" verifiedAt={item.oldest_verified_at} compact />}
        </div>
      )}
      <div className="relative z-10 flex items-center justify-between border-t border-border pt-1">
        <CompareToggle courseId={item.course.id} />
        <EnglishStatusLine status={item.english.student_status} />
      </div>
    </Card>
  );
}

export function CompareTray() {
  const s = useStore();
  if (!s.hydrated || s.compare.length === 0 || !s.flags["phase2.directory"]) return null;
  return (
    <div className="fixed inset-x-0 bottom-16 z-30 px-4 pb-2 lg:bottom-4">
      <div className="mx-auto flex max-w-xl items-center gap-3 rounded-[12px] border border-border bg-bg p-2 pl-4 shadow-lg animate-slide-up">
        <span className="flex-1 text-sm"><b>{s.compare.length}</b> of 4 courses selected</span>
        <Button variant="ghost" size="sm" onClick={s.clearCompare}>Clear</Button>
        <Button asChild size="sm"><Link href={`/compare?c=${s.compare.join(",")}`}>Compare ({s.compare.length}/4) <ArrowRight /></Link></Button>
      </div>
    </div>
  );
}

export function EligibilityChecklist({ e, className }: { e: Eligibility; className?: string }) {
  return (
    <ul className={cn("flex flex-col divide-y divide-border", className)}>
      {e.items.filter((i) => i.kind !== "deadline" || i.status === "gap").map((i) => {
        const ui = STATUS_UI[i.status];
        return (
          <li key={i.kind} className="flex gap-3 py-3">
            <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full", i.status === "meets" ? "bg-success-soft" : i.status === "gap" ? "bg-warning-soft" : "bg-surface-2")}>
              <ui.icon className={cn("size-4", ui.tone)} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{i.label}</span>
                <span className={cn("text-xs font-semibold", ui.tone)}>{ui.label}</span>
              </div>
              <span className="text-muted">Required: {i.required}</span>
              <span className="text-muted">You: {i.yours}</span>
              {i.gaps.map((g) => <span key={g} className="text-warning">{g}</span>)}
              {i.basis === "estimate" && <Badge tone="unknown" icon={false} className="self-start">Estimate</Badge>}
              {i.action && <Link href={i.action.href} className="mt-1 inline-flex items-center gap-1 self-start text-sm font-medium text-primary hover:underline">{i.action.label} <ChevronRight className="size-4" /></Link>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="hidden text-sm text-muted md:block">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((i, k) => (
          <li key={k} className="flex items-center gap-1">
            {k > 0 && <ChevronRight className="size-3.5" aria-hidden />}
            {i.href ? <Link href={i.href} className="hover:text-text hover:underline">{i.label}</Link> : <span aria-current="page" className="text-text">{i.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageTitle({ title, sub, action }: { title: string; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 py-6">
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** Phase-gated screen: shows "Coming soon" with notify-me when the flag is off (10 §3.1). */
export function FlagGate({ flag, title, children }: { flag: FlagKey; title: string; children: React.ReactNode }) {
  const s = useStore();
  const toast = useToast();
  if (!s.hydrated) return <div className="container-page py-16" />;
  if (s.flags[flag]) return <>{children}</>;
  return (
    <div className="container-page flex flex-col items-center gap-4 py-20 text-center">
      <BellRing className="size-10 text-primary" />
      <h1 className="text-2xl font-semibold">{title} is coming soon</h1>
      <p className="max-w-md text-muted">We're building this now. We'll let you know as soon as it's ready.</p>
      <Button onClick={() => toast({ title: "We'll notify you when it launches" })}>Notify me</Button>
      <p className="text-xs text-muted">Prototype: turn on <code>{flag}</code> in Prototype controls.</p>
    </div>
  );
}

export function SignInGate({ children, reason }: { children: React.ReactNode; reason: string }) {
  const s = useStore();
  if (!s.hydrated) return <div className="container-page py-16" />;
  if (s.user) return <>{children}</>;
  return (
    <div className="container-page flex flex-col items-center gap-4 py-20 text-center">
      <Lock className="size-10 text-primary" />
      <h1 className="text-2xl font-semibold">Sign in to {reason}</h1>
      <p className="max-w-md text-muted">Use your mobile number or Google account. It takes less than a minute.</p>
      <Button asChild><Link href={`/auth/sign-in?return_to=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : "/")}&context=${encodeURIComponent(reason)}`}>Sign in or create account</Link></Button>
    </div>
  );
}
