"use client";
import * as React from "react";
import { Building2, CameraOff, Mic, Video } from "lucide-react";
import { cn } from "@repo/ui";
import { READINESS, type Format, type InterviewTypeCode, type Readiness } from "@/lib/interview/types";

export function TypeIcon({ format, type, className }: { format: Format; type?: InterviewTypeCode; className?: string }) {
  const I = format === "recorded" ? Video : type === "uk_ukvi" ? Building2 : Mic;
  return <I className={className} />;
}

/** Self-view. Mirrored like every video-call app; recordings are not mirrored. */
export function CameraTile({ stream, className, children, mirrored = true }: { stream: MediaStream | null; className?: string; children?: React.ReactNode; mirrored?: boolean }) {
  const ref = React.useRef<HTMLVideoElement>(null);
  React.useEffect(() => { if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream; }, [stream]);
  return (
    <div className={cn("relative overflow-hidden bg-[#0d1424]", className)}>
      {stream && stream.getVideoTracks().length ? (
        <video ref={ref} autoPlay playsInline muted className={cn("size-full object-cover", mirrored && "-scale-x-100")} />
      ) : (
        <div className="grid size-full place-items-center text-white/50"><CameraOff className="size-10" /></div>
      )}
      {children}
    </div>
  );
}

export function LevelMeter({ level, className }: { level: number; className?: string }) {
  const bars = 12;
  return (
    <div className={cn("flex h-5 items-end gap-0.5", className)} aria-hidden>
      {Array.from({ length: bars }).map((_, i) => (
        <span key={i} className={cn("w-1.5 rounded-sm transition-[height] duration-75", level * bars > i ? (i > bars * 0.8 ? "bg-warning" : "bg-success") : "bg-current opacity-25")}
          style={{ height: `${30 + (i / bars) * 70}%` }} />
      ))}
    </div>
  );
}

export function ReadinessPill({ readiness, className }: { readiness: Readiness; className?: string }) {
  const c = READINESS[readiness];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
      c.tone === "success" ? "bg-success-soft text-success" : c.tone === "warning" ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger", className)}>
      <span className={cn("size-1.5 rounded-full", c.tone === "success" ? "bg-success" : c.tone === "warning" ? "bg-warning" : "bg-danger")} />{c.label}
    </span>
  );
}

export function scoreTone(n: number | null | undefined) {
  if (n == null) return "text-muted";
  return n >= 75 ? "text-success" : n >= 55 ? "text-warning" : "text-danger";
}

export const mmss = (sec: number) => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.max(0, Math.floor(sec)) % 60).padStart(2, "0")}`;

export function formatDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return iso ? new Date(iso).toLocaleDateString("en-GB", opts) : "";
}

export function daysLeft(iso: string | null | undefined) {
  if (!iso) return null;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

/** Score bar with the interview-ready line at 75: the same in the report and on the landing preview. */
export const READY_LINE = 75;
/** `growDelay` (ms) makes the fill grow in from the left once, after that delay. */
export function ReadyBar({ value, className, growDelay }: { value: number | null | undefined; className?: string; growDelay?: number }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <span className={cn("relative block h-1.5 rounded-full bg-surface-2", className)}>
      <span className={cn("block h-full rounded-full", v >= READY_LINE ? "bg-success" : v >= 55 ? "bg-warning" : "bg-danger", growDelay !== undefined && "grow-x")}
        style={{ width: `${v}%`, ...(growDelay !== undefined ? { ["--d" as string]: `${growDelay}ms` } : {}) }} />
      <span aria-hidden className="absolute -top-1 h-3.5 w-px bg-text/40" style={{ left: `${READY_LINE}%` }} />
    </span>
  );
}
