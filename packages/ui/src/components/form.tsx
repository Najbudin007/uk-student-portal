"use client";
import * as React from "react";
import { Checkbox as CheckboxPrimitive, Switch as SwitchPrimitive, Slider as SliderPrimitive, Label as LabelPrimitive } from "radix-ui";
import { Check, Minus, Plus } from "lucide-react";
import { cn } from "../lib/cn";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "h-11 w-full rounded-[10px] border border-border bg-bg px-3 text-base text-text shadow-[0_1px_2px_rgb(14_23_54/0.04)] transition-[border-color,box-shadow] duration-150 placeholder:text-muted hover:border-text/25 focus-visible:border-primary focus-visible:shadow-[0_0_0_3px_var(--primary-soft)] focus-visible:outline-none aria-[invalid=true]:border-danger disabled:opacity-60",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn("min-h-24 w-full rounded-[10px] border border-border bg-bg p-3 text-base text-text transition-[border-color,box-shadow] duration-150 placeholder:text-muted hover:border-text/25 focus-visible:border-primary focus-visible:shadow-[0_0_0_3px_var(--primary-soft)] focus-visible:outline-none", className)}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";

export const NativeSelect = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn("h-11 w-full rounded-[10px] border border-border bg-bg px-3 text-base text-text transition-[border-color,box-shadow] duration-150 hover:border-text/25 focus-visible:border-primary focus-visible:shadow-[0_0_0_3px_var(--primary-soft)] focus-visible:outline-none", className)}
      {...props}
    />
  ),
);
NativeSelect.displayName = "NativeSelect";

export function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return <LabelPrimitive.Root className={cn("text-sm font-medium text-text", className)} {...props} />;
}

/** Label + control + hint/error wired with aria-describedby (10 §5 inline validation). */
export function Field({
  label, hint, error, children, id, className,
}: { label: React.ReactNode; hint?: React.ReactNode; error?: string; children: React.ReactElement<Record<string, unknown>>; id: string; className?: string }) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {React.cloneElement(children, { id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && !error && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}

export function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        "peer grid size-5 shrink-0 place-items-center rounded-[5px] border border-muted bg-bg data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-fg",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator>
        <Check className="size-3.5" strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export function CheckboxRow({ id, label, count, checked, onCheckedChange, disabled }: {
  id: string; label: React.ReactNode; count?: number; checked: boolean; onCheckedChange: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <label htmlFor={id} className={cn("flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-1 text-sm hover:bg-surface", disabled && "opacity-50")}>
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onCheckedChange(v === true)} disabled={disabled} />
      <span className="flex-1">{label}</span>
      {count !== undefined && <span className="text-xs tabular-nums text-muted">{count}</span>}
    </label>
  );
}

export function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent bg-border transition-colors data-[state=checked]:bg-primary",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block size-5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5" />
    </SwitchPrimitive.Root>
  );
}

export function RangeSlider({ className, ...props }: React.ComponentProps<typeof SliderPrimitive.Root>) {
  const thumbs = (props.value ?? props.defaultValue ?? [0]).length;
  return (
    <SliderPrimitive.Root className={cn("relative flex h-10 w-full touch-none select-none items-center", className)} {...props}>
      <SliderPrimitive.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-border">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      {Array.from({ length: thumbs }).map((_, i) => (
        <SliderPrimitive.Thumb
          key={i}
          aria-label={thumbs > 1 ? (i === 0 ? "Minimum" : "Maximum") : undefined}
          className="block size-6 rounded-full border-2 border-primary bg-bg shadow"
        />
      ))}
    </SliderPrimitive.Root>
  );
}

/** Band-score stepper (0.5 steps for IELTS, 1 for PTE). */
export function Stepper({
  value, onChange, min, max, step, label, format = (v: number) => v.toFixed(step < 1 ? 1 : 0), placeholder = "—",
}: { value: number | null; onChange: (v: number | null) => void; min: number; max: number; step: number; label: string; format?: (v: number) => string; placeholder?: string }) {
  const dec = () => onChange(value === null ? max : Math.max(min, +(value - step).toFixed(1)));
  const inc = () => onChange(value === null ? min : Math.min(max, +(value + step).toFixed(1)));
  return (
    <div className="flex items-center justify-between gap-2" role="group" aria-label={label}>
      <span className="text-sm">{label}</span>
      <div className="flex items-center gap-1">
        <button type="button" onClick={dec} aria-label={`Decrease ${label}`} className="grid size-9 place-items-center rounded-[8px] border border-border hover:bg-surface"><Minus className="size-4" /></button>
        <output className="w-12 text-center font-medium tabular-nums" aria-live="polite">{value === null ? placeholder : format(value)}</output>
        <button type="button" onClick={inc} aria-label={`Increase ${label}`} className="grid size-9 place-items-center rounded-[8px] border border-border hover:bg-surface"><Plus className="size-4" /></button>
      </div>
    </div>
  );
}
