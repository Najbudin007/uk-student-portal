"use client";
import * as React from "react";
import { Building2, Mic, Video, Sparkles, Cpu, CameraOff } from "lucide-react";
import { Badge, cn } from "@repo/ui";
import type { Engine, InterviewType, Readiness } from "@/lib/interview/types";
import { READINESS_COPY } from "@/lib/interview/engine";

export function TypeIcon({ t, className }: { t: InterviewType; className?: string }) {
  const I = t.format === "recorded" ? Video : t.code === "uk_ukvi_credibility" ? Building2 : Mic;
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
  const c = READINESS_COPY[readiness];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
      c.tone === "success" ? "bg-success-soft text-success" : c.tone === "warning" ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger", className)}>
      <span className={cn("size-1.5 rounded-full", c.tone === "success" ? "bg-success" : c.tone === "warning" ? "bg-warning" : "bg-danger")} />{c.label}
    </span>
  );
}

export function EngineBadge({ engine, model }: { engine: Engine; model?: string | null }) {
  return engine === "claude"
    ? <Badge tone="ai" icon={false} className="gap-1"><Sparkles className="size-3.5" />AI interviewer{model ? ` · ${model}` : ""}</Badge>
    : <Badge tone="neutral" icon={false} className="gap-1"><Cpu className="size-3.5" />Offline practice engine</Badge>;
}

export function scoreTone(n: number) {
  return n >= 75 ? "text-success" : n >= 55 ? "text-warning" : "text-danger";
}

export const mmss = (sec: number) => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.max(0, Math.floor(sec)) % 60).padStart(2, "0")}`;
