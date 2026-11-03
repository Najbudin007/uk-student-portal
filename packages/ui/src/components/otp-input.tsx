"use client";
import * as React from "react";
import { cn } from "../lib/cn";

/** Six auto-advancing boxes; paste + one-time-code autofill (10 §6.1 Screen B). */
export function OtpInput({ length = 6, onComplete, error, disabled, label = "6-digit code" }: {
  length?: number; onComplete: (code: string) => void; error?: boolean; disabled?: boolean; label?: string;
}) {
  const [digits, setDigits] = React.useState<string[]>(Array(length).fill(""));
  const refs = React.useRef<(HTMLInputElement | null)[]>([]);

  React.useEffect(() => {
    if (error) {
      setDigits(Array(length).fill(""));
      refs.current[0]?.focus();
    }
  }, [error, length]);

  const commit = (next: string[]) => {
    setDigits(next);
    if (next.every((d) => d !== "")) onComplete(next.join(""));
  };

  const handleChange = (i: number, raw: string) => {
    const val = raw.replace(/\D/g, "");
    if (!val) return;
    const next = [...digits];
    // Handles autofill / paste of the full code into one box.
    val.slice(0, length - i).split("").forEach((ch, k) => { next[i + k] = ch; });
    const nextIndex = Math.min(length - 1, i + val.length);
    refs.current[nextIndex]?.focus();
    commit(next);
  };

  const handleKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const next = [...digits];
      if (next[i]) next[i] = "";
      else if (i > 0) { next[i - 1] = ""; refs.current[i - 1]?.focus(); }
      setDigits(next);
    } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < length - 1) refs.current[i + 1]?.focus();
  };

  return (
    <div role="group" aria-label={label} className={cn("flex justify-between gap-2", error && "animate-shake")}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          value={d}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={error || undefined}
          maxLength={i === 0 ? length : 1}
          autoFocus={i === 0}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKey(i, e)}
          onFocus={(e) => e.target.select()}
          className={cn(
            "h-14 w-full max-w-12 rounded-[8px] border bg-bg text-center text-2xl font-semibold tabular-nums",
            error ? "border-danger" : "border-border",
          )}
        />
      ))}
    </div>
  );
}
