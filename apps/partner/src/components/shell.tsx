"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, LogOut, Menu, Settings, UserPlus, Users, UsersRound } from "lucide-react";
import { Banner, BrandMark, Button, Card, NativeSelect, Skeleton, SkeletonPage, cn } from "@repo/ui";
import { api, getSession, type Me, type Role } from "@/lib/api";

const Ctx = React.createContext<Me | null>(null);
export const useMe = () => React.useContext(Ctx) as Me;
export const isRole = (me: Me | null, ...roles: Role[]) => !!me && roles.includes(me.role);

const NAV: { href: string; label: string; icon: React.ComponentType<{ className?: string }>; roles: Role[] }[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["consultancy_owner", "consultancy_counsellor", "consultancy_viewer"] },
  { href: "/students", label: "Students", icon: Users, roles: ["consultancy_owner", "consultancy_counsellor"] },
  { href: "/invite", label: "Invite students", icon: UserPlus, roles: ["consultancy_owner", "consultancy_counsellor", "consultancy_viewer"] },
  { href: "/team", label: "Team", icon: UsersRound, roles: ["consultancy_owner", "consultancy_counsellor", "consultancy_viewer"] },
  { href: "/settings", label: "Settings", icon: Settings, roles: ["consultancy_owner"] },
];

export const DISCLOSURE = "InterviewReady is independent and not affiliated with any UK university, UKVI or the Home Office.";

/** Consultancy portal frame (docs/spec/11 §8). Public pages (sign in, accept invite) render without it. */
export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [me, setMe] = React.useState<Me | null | undefined>(undefined);
  const [blocked, setBlocked] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const isPublic = pathname.startsWith("/login") || pathname.startsWith("/accept-invite");
  React.useEffect(() => {
    if (isPublic) return;
    getSession().then((s) => { setMe(s.user); setBlocked(s.error?.message ?? null); }).catch(() => setMe(null));
    setOpen(false);
  }, [pathname, isPublic]);
  if (isPublic) return <>{children}<Footer /></>;
  if (me === undefined) return <ShellSkeleton />;
  if (!me && blocked) return <Blocked message={blocked} />;
  if (!me) { if (typeof window !== "undefined") location.assign("/login"); return null; }

  const switchTo = async (id: string) => { await api("/api/auth/switch", { method: "POST", body: { consultancy: id } }); location.assign("/"); };
  const nav = (
    <nav className="flex flex-col gap-1">
      {NAV.filter((n) => n.roles.includes(me.role)).map((n) => {
        const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={cn("flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm transition-colors duration-150", active ? "bg-bg font-medium text-text shadow-card" : "text-muted hover:bg-surface-2 hover:text-text")}>
            <n.icon className={cn("size-4", active && "text-primary")} />{n.label}
          </Link>
        );
      })}
    </nav>
  );
  return (
    <Ctx.Provider value={me}>
      <div className="grid min-h-dvh lg:grid-cols-[248px_1fr] lg:bg-[linear-gradient(to_right,var(--surface)_248px,var(--border)_248px,var(--border)_249px,transparent_249px)]">
        <aside className={cn("flex-col gap-4 border-r border-border bg-surface p-4 lg:sticky lg:top-0 lg:flex lg:h-dvh", open ? "flex" : "hidden")}>
          <Brand me={me} />
          {me.memberships.length > 1 && (
            <NativeSelect aria-label="Consultancy" value={me.consultancy.id} onChange={(e) => switchTo(e.target.value)}>
              {me.memberships.map((m) => <option key={m.consultancy_id} value={m.consultancy_id}>{m.name}</option>)}
            </NativeSelect>
          )}
          {nav}
          <div className="mt-auto rounded-[14px] border border-border bg-bg p-3 text-xs text-muted">
            <p className="text-sm font-medium text-text">{me.first_name} {me.last_name}</p>
            <p className="capitalize">{me.role_label}</p>
            <Button size="sm" variant="ghost" className="mt-2 px-0" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); location.assign("/login"); }}><LogOut /> Sign out</Button>
          </div>
        </aside>
        <div className="flex min-w-0 flex-col">
          <header className="flex items-center gap-3 border-b border-border p-3 lg:hidden">
            <Button size="icon" variant="ghost" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}><Menu /></Button>
            <Brand me={me} />
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 animate-fade-in p-4 md:p-6 lg:p-10">{children}</main>
          <Footer />
        </div>
      </div>
    </Ctx.Provider>
  );
}

function Brand({ me }: { me: Me }) {
  return (
    <div className="flex items-center gap-2">
      {me.consultancy.logo_url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={me.consultancy.logo_url} alt="" className="size-8 rounded object-contain" />
        : <BrandMark />}
      <div className="min-w-0 leading-tight">
        <p className="truncate font-display text-base font-semibold tracking-tight">{me.consultancy.name}</p>
        <p className="text-xs text-muted">InterviewReady partner</p>
      </div>
    </div>
  );
}

function Blocked({ message }: { message: string }) {
  return (
    <div className="grid min-h-dvh place-items-center p-4">
      <Card className="flex w-full max-w-md flex-col gap-4 p-6">
        <Banner tone="warning" title="You can't use the portal right now">{message}</Banner>
        <Button variant="secondary" onClick={async () => { await api("/api/auth/logout", { method: "POST" }).catch(() => null); location.assign("/login"); }}>Sign out</Button>
      </Card>
    </div>
  );
}

function Footer() {
  return <footer className="border-t border-border px-4 py-3 text-center text-xs text-muted md:px-6">{DISCLOSURE}</footer>;
}

/** While the session loads: the portal's own shape, shimmering. */
function ShellSkeleton() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[248px_1fr]">
      <aside className="hidden flex-col gap-2 border-r border-border bg-surface p-4 lg:flex" aria-hidden>
        <Skeleton className="mb-6 h-9 w-44" />
        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-9 w-full rounded-[10px]" />)}
      </aside>
      <main className="p-4 md:p-6 lg:p-10"><SkeletonPage label="Loading the portal" /></main>
    </div>
  );
}
