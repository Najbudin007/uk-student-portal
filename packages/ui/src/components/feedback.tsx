"use client";
import * as React from "react";
import { X, Info, Sparkles, SearchX, AlertCircle } from "lucide-react";
import { cn } from "../lib/cn";
import { Button } from "./button";

/* ---------- Toast with Undo (10 §1.7, §5) ---------- */
type ToastItem = { id: number; title: string; action?: { label: string; onClick: () => void } };
const ToastCtx = React.createContext<(t: Omit<ToastItem, "id">) => void>(() => {});
export const useToast = () => React.useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const push = React.useCallback((t: Omit<ToastItem, "id">) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-2), { ...t, id }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[4.5rem] z-[60] flex flex-col items-center gap-2 px-4 md:top-auto md:bottom-6">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[12px] bg-text px-4 py-3 text-sm text-bg shadow-lg animate-slide-up">
            <span className="flex-1">{t.title}</span>
            {t.action && (
              <button
                className="font-semibold underline underline-offset-4"
                onClick={() => { t.action?.onClick(); setItems((xs) => xs.filter((x) => x.id !== t.id)); }}
              >
                {t.action.label}
              </button>
            )}
            <button aria-label="Dismiss" onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))}><X className="size-4" /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-surface-2", className)} aria-hidden />;
}

export function EmptyState({ title, body, action, icon: Icon = SearchX, className }: { title: string; body?: React.ReactNode; action?: React.ReactNode; icon?: React.ComponentType<{ className?: string }>; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-[12px] border border-dashed border-border px-6 py-10 text-center", className)}>
      <Icon className="size-8 text-muted" />
      <h3 className="text-lg font-semibold">{title}</h3>
      {body && <div className="max-w-md text-sm text-muted">{body}</div>}
      {action}
    </div>
  );
}

export function Banner({ tone = "info", title, children, action, className }: { tone?: "info" | "warning" | "danger" | "success"; title?: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  const tones = {
    info: "bg-primary-soft text-text border-primary/20",
    warning: "bg-warning-soft text-text border-warning/30",
    danger: "bg-danger-soft text-text border-danger/30",
    success: "bg-success-soft text-text border-success/30",
  } as const;
  const iconTone = { info: "text-primary", warning: "text-warning", danger: "text-danger", success: "text-success" }[tone];
  return (
    <div className={cn("flex gap-3 rounded-[12px] border p-3 text-sm", tones[tone], className)} role={tone === "danger" ? "alert" : "status"}>
      <AlertCircle className={cn("mt-0.5 size-5 shrink-0", iconTone)} />
      <div className="flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children}
      </div>
      {action}
    </div>
  );
}

/** "Recommendations are guidance…" style note. */
export function DisclaimerNote({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-start gap-2 text-xs text-muted", className)}>
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

/** Visually distinct container for AI-generated text (10 §1.4). */
export function AIGuidanceCard({ title = "AI guidance", children, footer, className }: { title?: string; children: React.ReactNode; footer?: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[12px] border border-ai/30 bg-ai-soft/60 p-4", className)} aria-label={title}>
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ai">
        <Sparkles className="size-3.5" aria-hidden /> {title}
      </p>
      <div className="text-sm text-text">{children}</div>
      {footer && <div className="mt-3 border-t border-ai/20 pt-2 text-xs text-muted">{footer}</div>}
    </section>
  );
}

export function ProgressRing({ value, size = 64, stroke = 6, label, tone = "primary" }: { value: number; size?: number; stroke?: number; label?: React.ReactNode; tone?: "primary" | "success" | "warning" | "ai" }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = { primary: "var(--primary)", success: "var(--success)", warning: "var(--warning)", ai: "var(--ai)" }[tone];
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${Math.round(value)}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--border)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (Math.min(100, Math.max(0, value)) / 100) * c} className="transition-[stroke-dashoffset] duration-500" />
      </svg>
      <span className="absolute text-sm font-semibold tabular-nums">{label ?? `${Math.round(value)}%`}</span>
    </div>
  );
}

export function ScoreBar({ label, value, max, target, display }: { label: string; value: number; max: number; target?: number; display?: string }) {
  const pct = (value / max) * 100;
  const tPct = target !== undefined ? (target / max) * 100 : undefined;
  const below = target !== undefined && value < target;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="font-medium tabular-nums">{display ?? value}{target !== undefined && <span className="text-muted"> / target {target}</span>}</span>
      </div>
      <div className="relative h-2 rounded-full bg-surface-2">
        <div className={cn("h-full rounded-full", below ? "bg-warning" : "bg-success")} style={{ width: `${pct}%` }} />
        {tPct !== undefined && <div className="absolute -top-1 h-4 w-0.5 bg-text" style={{ left: `${tPct}%` }} aria-hidden />}
      </div>
    </div>
  );
}

export function Chip({ children, onRemove, className }: { children: React.ReactNode; onRemove?: () => void; className?: string }) {
  return (
    <span className={cn("inline-flex min-h-8 items-center gap-1 rounded-full border border-border bg-surface pl-3 text-sm", onRemove ? "pr-1" : "pr-3", className)}>
      {children}
      {onRemove && (
        <button type="button" onClick={onRemove} className="grid size-7 place-items-center rounded-full hover:bg-surface-2" aria-label={`Remove ${typeof children === "string" ? children : "filter"}`}>
          <X className="size-3.5" />
        </button>
      )}
    </span>
  );
}

export function ToggleChip({ pressed, onPressedChange, children }: { pressed: boolean; onPressedChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onPressedChange(!pressed)}
      className={cn("min-h-10 rounded-full border px-4 text-sm font-medium transition-colors", pressed ? "border-primary bg-primary-soft text-primary" : "border-border bg-bg hover:bg-surface")}
    >
      {children}
    </button>
  );
}

export function Stat({ label, value, sub, className }: { label: string; value: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-32 flex-col gap-0.5", className)}>
      <span className="text-xs text-muted">{label}</span>
      <span className="text-base font-semibold">{value}</span>
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </div>
  );
}

export function SectionHeading({ title, action, id, className }: { title: string; action?: React.ReactNode; id?: string; className?: string }) {
  return (
    <div className={cn("mb-3 flex items-end justify-between gap-4", className)}>
      <h2 id={id} className="text-xl font-semibold">{title}</h2>
      {action}
    </div>
  );
}

