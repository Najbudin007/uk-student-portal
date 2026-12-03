"use client";
import * as React from "react";

/** Marks its subtree `data-inview="true"` the first time it scrolls into view, which starts the .reveal* animations. */
export function InView({ children, className, id, threshold = 0.2, as: Tag = "div" }: { children: React.ReactNode; className?: string; id?: string; threshold?: number; as?: "div" | "section" | "ol" }) {
  const ref = React.useRef<HTMLElement>(null);
  const [seen, setSeen] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return React.createElement(Tag, { ref, id, className, "data-inview": seen ? "true" : "false" }, children);
}

/** Counts up to `value` once after mount; renders the final value on the server and with reduced motion. */
export function CountUp({ value, delay = 0, duration = 1100 }: { value: number; delay?: number; duration?: number }) {
  const [n, setN] = React.useState(value);
  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0; const start = performance.now() + delay;
    setN(0);
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / duration));
      setN(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, delay, duration]);
  return <>{n}</>;
}

/** A small voice waveform; bars move only while `live`. */
export function Waveform({ bars = 9, className, barClassName = "bg-primary" }: { bars?: number; className?: string; barClassName?: string }) {
  const heights = [40, 75, 55, 100, 65, 85, 45, 70, 50, 90, 60];
  return (
    <span aria-hidden className={`flex h-6 items-center gap-[3px] ${className ?? ""}`}>
      {Array.from({ length: bars }, (_, i) => (
        <span key={i} className={`wave-bar w-[3px] rounded-full ${barClassName}`} style={{ height: `${heights[i % heights.length]}%`, ["--d" as string]: `${(i * 97) % 600}ms` }} />
      ))}
    </span>
  );
}
