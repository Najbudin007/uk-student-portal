"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Search, GraduationCap, MapPin, BookOpen, Building2 } from "lucide-react";
import { cn } from "@repo/ui";
import { suggest, type Suggestion } from "@/lib/search";

const ICON = { course: GraduationCap, university: Building2, city: MapPin, subject: BookOpen } as const;

/** Course-or-university box with autocomplete (SRCH-19): min 2 chars, debounced 200 ms, top 8. */
export function SearchBox({ className, size = "md", placeholder = "Course or university", autoFocus, onNavigate }: {
  className?: string; size?: "md" | "lg"; placeholder?: string; autoFocus?: boolean; onNavigate?: () => void;
}) {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [items, setItems] = React.useState<Suggestion[]>([]);
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const id = React.useId();

  React.useEffect(() => {
    const t = setTimeout(() => { setItems(suggest(q)); setActive(-1); }, 200);
    return () => clearTimeout(t);
  }, [q]);

  const go = (href: string) => { setOpen(false); onNavigate?.(); router.push(href); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (active >= 0 && items[active]) return go(items[active]!.href);
    go(q.trim() ? `/courses?q=${encodeURIComponent(q.trim())}` : "/courses");
  };

  return (
    <form role="search" onSubmit={submit} className={cn("relative w-full", className)}>
      <label htmlFor={id} className="sr-only">{placeholder}</label>
      <Search className={cn("pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted", size === "lg" ? "size-5" : "size-4")} aria-hidden />
      <input
        id={id}
        role="combobox"
        aria-expanded={open && items.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        value={q}
        placeholder={placeholder}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
          if (e.key === "Escape") setOpen(false);
        }}
        className={cn("w-full rounded-[8px] border border-border bg-bg pl-10 pr-3 text-base", size === "lg" ? "h-14 text-lg" : "h-10")}
      />
      {open && items.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-[12px] border border-border bg-bg py-1 shadow-lg">
          {items.map((s, i) => {
            const Icon = ICON[s.type];
            return (
              <li key={`${s.type}-${s.label}`} id={`${id}-opt-${i}`} role="option" aria-selected={active === i}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(s.href)}
                  className={cn("flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm hover:bg-surface", active === i && "bg-surface")}>
                  <Icon className="size-4 shrink-0 text-muted" />
                  <span className="flex-1 truncate">{s.label}</span>
                  {s.sub && <span className="shrink-0 text-xs text-muted">{s.sub}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </form>
  );
}
