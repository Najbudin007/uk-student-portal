"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ClipboardCheck, FlaskConical, LibraryBig, LogOut, Route, Users, Wallet } from "lucide-react";
import { Button, cn } from "@repo/ui";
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
  if (staff === undefined) return <div className="p-10 text-muted">Loading…</div>;
  if (staff === null) { if (typeof window !== "undefined") location.assign("/login"); return null; }
  return (
    <Ctx.Provider value={staff}>
      <div className="grid min-h-dvh lg:grid-cols-[240px_1fr]">
        <aside className="flex flex-col gap-1 border-r border-border bg-surface p-4">
          <p className="mb-4 px-2 font-semibold">InterviewReady <span className="text-xs text-muted">admin</span></p>
          {NAV.filter((n) => can(staff, ...n.perms)).map((n) => (
            <Link key={n.href} href={n.href} className={cn("flex items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-surface-2", pathname.startsWith(n.href) && "bg-surface-2 font-medium text-primary")}>
              <n.icon className="size-4" />{n.label}
            </Link>
          ))}
          <div className="mt-auto border-t border-border pt-3 text-xs text-muted">
            <p>{staff.first_name} {staff.last_name}</p>
            <p>{staff.roles.join(", ")}</p>
            <Button size="sm" variant="ghost" className="mt-2 px-0" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); location.assign("/login"); }}><LogOut /> Sign out</Button>
          </div>
        </aside>
        <main className="min-w-0 p-6">{children}</main>
      </div>
    </Ctx.Provider>
  );
}
