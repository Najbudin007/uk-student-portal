"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ClipboardCheck, FlaskConical, LibraryBig, LogOut, Route, Users, Wallet } from "lucide-react";
import { BrandWordmark, Button, Skeleton, SkeletonTable, cn } from "@repo/ui";
import { api, getSession, type Staff } from "@/lib/api";

const Ctx = React.createContext<Staff | null>(null);
export const useStaff = () => React.useContext(Ctx);
export const can = (s: Staff | null, ...perms: string[]) => !!s && perms.some((p) => s.permissions.includes(p));

const NAV = [
  { href: "/reviews", label: "Review queue", icon: ClipboardCheck, perms: ["evaluations.review"] },
  { href: "/content", label: "Question bank", icon: LibraryBig, perms: ["interview_content.manage", "question_sources.verify"] },
  { href: "/calibration", label: "Calibration", icon: FlaskConical, perms: ["evaluations.review", "ai_config.manage"] },
  { href: "/patterns", label: "University patterns", icon: Route, perms: ["interview_content.manage", "question_sources.verify"] },
  { href: "/students", label: "Students", icon: Users, perms: ["users.view_any"] },
  { href: "/tenants", label: "Consultancies", icon: Building2, perms: ["consultancies.manage"] },
  { href: "/revenue", label: "Revenue", icon: Wallet, perms: ["revenue.view"] },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [staff, setStaff] = React.useState<Staff | null | undefined>(undefined);
  React.useEffect(() => { getSession().then(setStaff).catch(() => setStaff(null)); }, [pathname]);
  if (pathname.startsWith("/login")) return <>{children}</>;
  if (staff === undefined) return <ShellSkeleton />;
  if (staff === null) { if (typeof window !== "undefined") location.assign("/login"); return null; }
  return (
    <Ctx.Provider value={staff}>
      <div className="grid min-h-dvh lg:grid-cols-[248px_1fr] lg:bg-[linear-gradient(to_right,var(--surface)_248px,var(--border)_248px,var(--border)_249px,transparent_249px)]">
        <aside className="flex flex-col gap-1 border-r border-border bg-surface p-4 lg:sticky lg:top-0 lg:h-dvh">
          <BrandWordmark suffix="Admin" className="mb-6 px-1 pt-1" />
          {NAV.filter((n) => can(staff, ...n.perms)).map((n) => (
            <Link key={n.href} href={n.href} aria-current={pathname.startsWith(n.href) ? "page" : undefined} className={cn("flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm transition-colors duration-150", pathname.startsWith(n.href) ? "bg-bg font-medium text-text shadow-card" : "text-muted hover:bg-surface-2 hover:text-text")}>
              <n.icon className={cn("size-4", pathname.startsWith(n.href) && "text-primary")} />{n.label}
            </Link>
          ))}
          <div className="mt-auto rounded-[14px] border border-border bg-bg p-3 text-xs text-muted">
            <p className="text-sm font-medium text-text">{staff.first_name} {staff.last_name}</p>
            <p>{staff.roles.map((r) => r.replace(/_/g, " ")).join(", ")}</p>
            <Button size="sm" variant="ghost" className="mt-2 px-0" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); location.assign("/login"); }}><LogOut /> Sign out</Button>
          </div>
        </aside>
        <main className="min-w-0 p-6 lg:p-10"><div className="mx-auto w-full max-w-6xl animate-fade-in">{children}</div></main>
      </div>
    </Ctx.Provider>
  );
}

/** While the session loads: the shell's own shape, shimmering. */
function ShellSkeleton() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[248px_1fr]" role="status" aria-busy="true">
      <span className="sr-only">Loading</span>
      <aside className="hidden flex-col gap-2 border-r border-border bg-surface p-4 lg:flex">
        <Skeleton className="mb-6 h-7 w-40" />
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-9 w-full rounded-[10px]" />)}
      </aside>
      <main className="flex flex-col gap-6 p-6 lg:p-10"><Skeleton className="h-9 w-64" /><SkeletonTable /></main>
    </div>
  );
}
