import * as React from "react";
import { BadgeCheck, AlertTriangle, CircleHelp, Sparkles, Check, X, Megaphone } from "lucide-react";
import { cn } from "../lib/cn";

const tones = {
  neutral: "bg-surface-2 text-text",
  verified: "bg-success-soft text-success",
  meets: "bg-success-soft text-success",
  stale: "bg-warning-soft text-warning",
  gap: "bg-warning-soft text-warning",
  disputed: "bg-danger-soft text-danger",
  unknown: "bg-surface-2 text-muted",
  ai: "bg-ai-soft text-ai",
  sponsored: "bg-sponsored-soft text-sponsored border border-border",
  primary: "bg-primary-soft text-primary",
} as const;

const icons: Partial<Record<keyof typeof tones, React.ComponentType<{ className?: string }>>> = {
  verified: BadgeCheck,
  meets: Check,
  stale: AlertTriangle,
  gap: X,
  disputed: AlertTriangle,
  unknown: CircleHelp,
  ai: Sparkles,
  sponsored: Megaphone,
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: keyof typeof tones;
  icon?: boolean;
}

export function Badge({ tone = "neutral", icon = true, className, children, ...props }: BadgeProps) {
  const Icon = icon ? icons[tone] : undefined;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
      {...props}
    >
      {Icon && <Icon className="size-3.5" aria-hidden />}
      {children}
    </span>
  );
}

/** Always-visible label for paid placements (non-negotiable rule 3). */
export function SponsoredBadge({ className }: { className?: string }) {
  return <Badge tone="sponsored" className={className}>Sponsored</Badge>;
}

/** Label for any AI-generated text block (rule 6). */
export function AIBadge({ children = "AI guidance", className }: { children?: React.ReactNode; className?: string }) {
  return <Badge tone="ai" className={className}>{children}</Badge>;
}
