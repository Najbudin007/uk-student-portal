"use client";
import * as React from "react";
import { Dialog as D, Tooltip as T, Popover as P, DropdownMenu as M, Tabs as TabsPrimitive, Accordion as A } from "radix-ui";
import { X, ChevronDown } from "lucide-react";
import { cn } from "../lib/cn";

/* Dialog — becomes a bottom sheet under md (10 §4). */
export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({ className, children, title, description, ...props }: React.ComponentProps<typeof D.Content> & { title: string; description?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/40 animate-fade-in" />
      <D.Content
        className={cn(
          "fixed z-50 flex max-h-[90dvh] flex-col overflow-hidden border border-border bg-bg shadow-xl animate-slide-up",
          "inset-x-0 bottom-0 rounded-t-[16px] md:inset-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[12px]",
          className,
        )}
        {...props}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border p-4">
          <div>
            <D.Title className="text-lg font-semibold">{title}</D.Title>
            {description ? <D.Description className="text-sm text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          </div>
          <D.Close className="grid size-9 place-items-center rounded-md hover:bg-surface" aria-label="Close"><X className="size-5" /></D.Close>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </D.Content>
    </D.Portal>
  );
}

/* Sheet — full-screen on mobile, side panel on desktop. */
export function SheetContent({ className, children, title, footer, side = "right", ...props }: React.ComponentProps<typeof D.Content> & { title: string; footer?: React.ReactNode; side?: "right" | "left" }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/40 animate-fade-in" />
      <D.Content
        className={cn(
          "fixed inset-0 z-50 flex flex-col bg-bg animate-slide-up md:inset-y-0 md:w-[420px] md:border-border",
          side === "right" ? "md:left-auto md:border-l" : "md:right-auto md:border-r",
          className,
        )}
        {...props}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <D.Title className="text-lg font-semibold">{title}</D.Title>
          <D.Description className="sr-only">{title}</D.Description>
          <D.Close className="grid size-10 place-items-center rounded-md hover:bg-surface" aria-label="Close"><X className="size-5" /></D.Close>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="border-t border-border p-4">{footer}</div>}
      </D.Content>
    </D.Portal>
  );
}

export const TooltipProvider = T.Provider;
export function Tooltip({ content, children }: { content: React.ReactNode; children: React.ReactNode }) {
  return (
    <T.Root delayDuration={200}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content sideOffset={6} className="z-50 max-w-xs rounded-md bg-text px-2.5 py-1.5 text-xs text-bg shadow animate-fade-in">
          {content}
          <T.Arrow className="fill-text" />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export function PopoverContent({ className, ...props }: React.ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content sideOffset={8} className={cn("z-50 w-72 rounded-[12px] border border-border bg-bg p-3 shadow-lg animate-fade-in", className)} {...props} />
    </P.Portal>
  );
}

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;
export function DropdownMenuContent({ className, ...props }: React.ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content sideOffset={8} align="end" className={cn("z-50 min-w-48 rounded-[12px] border border-border bg-bg p-1 shadow-lg animate-fade-in", className)} {...props} />
    </M.Portal>
  );
}
export function DropdownMenuItem({ className, ...props }: React.ComponentProps<typeof M.Item>) {
  return <M.Item className={cn("flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-surface [&_svg]:size-4", className)} {...props} />;
}
export function DropdownMenuLabel({ className, ...props }: React.ComponentProps<typeof M.Label>) {
  return <M.Label className={cn("px-3 py-1.5 text-xs font-medium text-muted", className)} {...props} />;
}
export const DropdownMenuSeparator = () => <M.Separator className="my-1 h-px bg-border" />;

export const Tabs = TabsPrimitive.Root;
export function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn("flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]", className)} {...props} />;
}
export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "-mb-px inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-medium text-muted hover:text-text data-[state=active]:border-primary data-[state=active]:text-text",
        className,
      )}
      {...props}
    />
  );
}
export const TabsContent = TabsPrimitive.Content;

export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-[8px] border border-border bg-surface p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("min-h-9 rounded-[6px] px-3 text-sm font-medium text-muted", value === o.value && "bg-bg text-text shadow-sm")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Accordion = A.Root;
export function AccordionItem({ value, title, badge, children, className }: { value: string; title: React.ReactNode; badge?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <A.Item value={value} className={cn("border-b border-border", className)}>
      <A.Header>
        <A.Trigger className="group flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left text-base font-medium transition-colors hover:text-primary">
          <span className="flex items-center gap-2">{title}{badge}</span>
          <ChevronDown className="size-5 shrink-0 text-muted transition-transform duration-200 ease-out group-data-[state=open]:rotate-180" />
        </A.Trigger>
      </A.Header>
      <A.Content className="pb-4">{children}</A.Content>
    </A.Item>
  );
}
