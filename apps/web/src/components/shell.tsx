"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Heart, Bell, Search, Home, Compass, BookOpenCheck, UserRound, ChevronDown, LogOut, Settings, CalendarDays, UserCog,
  FlaskConical, Moon, Sun, RotateCcw, Columns3,
} from "lucide-react";
import {
  Button, cn, Dialog, DialogTrigger, SheetContent, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, Switch, Badge,
} from "@repo/ui";
import { DEMO_USER, FLAGS, useAllShortlistItems, useStore, type FlagKey } from "@/lib/store";
import { SearchBox } from "./search-box";

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2 font-semibold tracking-tight", className)} aria-label="InterviewReady home">
      <span className="grid size-8 place-items-center rounded-[8px] bg-primary text-sm font-bold text-primary-fg">IR</span>
      <span className="hidden text-lg sm:inline">InterviewReady</span>
    </Link>
  );
}

function NavMenu({ label, items }: { label: string; items: { href: string; label: string; flag?: FlagKey; soon?: boolean }[] }) {
  const { flags } = useStore();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-10 items-center gap-1 whitespace-nowrap rounded-md px-3 text-sm font-medium hover:bg-surface">
        {label} <ChevronDown className="size-4 text-muted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {items.filter((i) => !i.flag || flags[i.flag]).map((i) => (
          <DropdownMenuItem key={i.href} asChild><Link href={i.href}>{i.label}</Link></DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ShortlistLink() {
  const items = useAllShortlistItems();
  const [pop, setPop] = React.useState(false);
  const prev = React.useRef(items.length);
  React.useEffect(() => {
    if (items.length > prev.current) { setPop(true); const t = setTimeout(() => setPop(false), 250); return () => clearTimeout(t); }
    prev.current = items.length;
  }, [items.length]);
  return (
    <Link href="/shortlist" className="relative inline-flex h-10 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-surface">
      <Heart className="size-5" /> <span className="hidden lg:inline">Shortlist</span>
      {items.length > 0 && (
        <span className={cn("grid min-w-5 place-items-center rounded-full bg-primary px-1 text-xs font-semibold text-primary-fg", pop && "animate-pop")} aria-label={`${items.length} saved`}>
          {items.length}
        </span>
      )}
    </Link>
  );
}

function CompareLink() {
  const { compare } = useStore();
  if (!compare.length) return null;
  return (
    <Link href={`/compare?c=${compare.join(",")}`} className="inline-flex h-10 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-surface">
      <Columns3 className="size-5" /> <span className="hidden lg:inline">Compare ({compare.length})</span>
    </Link>
  );
}

export function Header() {
  const { user, signOut, flags, hydrated } = useStore();
  const router = useRouter();
  const [mobileSearch, setMobileSearch] = React.useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-fg">Skip to content</a>
      <div className="container-page flex h-16 items-center gap-2">
        <Logo className="mr-2" />
        {/* Desktop nav */}
        {hydrated && !user && (
          <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
            {[
              { href: "/universities", label: "Universities" },
              { href: "/courses", label: "Courses" },
              { href: "/prep/ielts", label: "IELTS", flag: "phase3.ielts" as FlagKey },
              { href: "/prep/pte", label: "PTE", flag: "phase4.pte" as FlagKey },
              { href: "/interviews", label: "Interview prep", flag: "phase3.interview" as FlagKey },
              { href: "/counsellors", label: "Counsellors", flag: "phase4.booking" as FlagKey },
            ].filter((i) => !i.flag || flags[i.flag]).map((i) => (
              <Link key={i.href} href={i.href} className="inline-flex h-10 items-center rounded-md px-3 text-sm font-medium hover:bg-surface">{i.label}</Link>
            ))}
          </nav>
        )}
        {hydrated && user && (
          <div className="hidden flex-1 items-center gap-1 lg:flex">
            <SearchBox className="mr-2 max-w-xs" />
            <nav aria-label="Main" className="flex items-center">
              <NavMenu label="Explore" items={[{ href: "/courses", label: "Courses" }, { href: "/universities", label: "Universities" }, { href: "/compare", label: "Compare" }, { href: "/saved-searches", label: "Saved searches" }]} />
              <NavMenu label="Prepare" items={[{ href: "/prep/ielts", label: "IELTS", flag: "phase3.ielts" }, { href: "/prep/pte", label: "PTE", flag: "phase4.pte" }, { href: "/interviews", label: "Interview practice", flag: "phase3.interview" }]} />
              <NavMenu label="Get help" items={[{ href: "/matches", label: "My matches", flag: "phase2.matching" }, { href: "/consultancies", label: "Consultancies", flag: "phase2.consultancies" }, { href: "/counsellors", label: "Counsellors", flag: "phase4.booking" }]} />
            </nav>
          </div>
        )}
        <div className="ml-auto flex items-center gap-1">
          <PrototypePanel />
          <button className="grid size-10 place-items-center rounded-md hover:bg-surface lg:hidden" aria-label="Search" onClick={() => setMobileSearch((v) => !v)}><Search className="size-5" /></button>
          <div className="hidden items-center lg:flex"><CompareLink /><ShortlistLink /></div>
          {hydrated && user ? (
            <>
              <Link href="/dashboard#notifications" className="relative grid size-10 place-items-center rounded-md hover:bg-surface" aria-label="Notifications, 2 unread">
                <Bell className="size-5" /><span className="absolute right-2 top-2 size-2 rounded-full bg-danger" />
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger className="hidden h-10 items-center gap-1 rounded-full pl-1 pr-2 hover:bg-surface lg:flex" aria-label="Account menu">
                  <span className="grid size-8 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary">{user.first_name[0]}{user.last_name[0]}</span>
                  <ChevronDown className="size-4 text-muted" />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuLabel>{user.first_name} {user.last_name}</DropdownMenuLabel>
                  <DropdownMenuItem asChild><Link href="/profile"><UserCog />Profile</Link></DropdownMenuItem>
                  {flags["phase4.booking"] && <DropdownMenuItem asChild><Link href="/bookings"><CalendarDays />Bookings</Link></DropdownMenuItem>}
                  <DropdownMenuItem asChild><Link href="/account"><Settings />Settings</Link></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => { signOut(); router.push("/"); }}><LogOut />Sign out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : hydrated ? (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex"><Link href="/auth/sign-in">Sign in</Link></Button>
              <Button asChild size="sm"><Link href="/auth/sign-in">Get started</Link></Button>
            </>
          ) : <div className="h-9 w-32" />}
        </div>
      </div>
      {mobileSearch && <div className="container-page pb-3 lg:hidden"><SearchBox autoFocus onNavigate={() => setMobileSearch(false)} /></div>}
    </header>
  );
}

export function BottomTabs() {
  const pathname = usePathname();
  const { user } = useStore();
  const items = useAllShortlistItems();
  const tabs = [
    { href: user ? "/dashboard" : "/", label: "Home", icon: Home, match: (p: string) => p === "/" || p.startsWith("/dashboard") },
    { href: "/courses", label: "Explore", icon: Compass, match: (p: string) => /^\/(courses|universities|compare|saved-searches)/.test(p) },
    { href: "/prepare", label: "Prepare", icon: BookOpenCheck, match: (p: string) => /^\/(prepare|prep|interviews)/.test(p) },
    { href: "/shortlist", label: "Shortlist", icon: Heart, match: (p: string) => p.startsWith("/shortlist"), count: items.length },
    { href: user ? "/me" : "/auth/sign-in", label: "Me", icon: UserRound, match: (p: string) => /^\/(me|account|profile|bookings|auth)/.test(p) },
  ];
  if (/^\/prep\/(ielts|pte)\/(writing|reading|speaking|task)/.test(pathname) || pathname.startsWith("/interviews/live")) return null;
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="grid grid-cols-5">
        {tabs.map((t) => {
          const active = t.match(pathname);
          return (
            <li key={t.label}>
              <Link href={t.href} aria-current={active ? "page" : undefined} className={cn("relative flex h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium", active ? "text-primary" : "text-muted")}>
                <t.icon className="size-6" strokeWidth={active ? 2.25 : 1.75} />
                {t.label}
                {!!t.count && <span className="absolute right-[22%] top-2 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-fg">{t.count}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="mt-16 border-t border-border bg-surface pb-24 lg:pb-0">
      <div className="container-page grid gap-8 py-10 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="text-muted">Discover, prepare and connect for study in the UK.</p>
          <Badge tone="stale" icon={false} className="self-start">Prototype · sample data</Badge>
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Explore</p>
          <Link href="/courses" className="text-muted hover:text-text">Courses</Link>
          <Link href="/universities" className="text-muted hover:text-text">Universities</Link>
          <Link href="/compare" className="text-muted hover:text-text">Compare</Link>
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Trust</p>
          <Link href="/how-we-verify" className="text-muted hover:text-text">How we verify data</Link>
          <Link href="/how-we-verify#ai" className="text-muted hover:text-text">How our AI works</Link>
          <Link href="/how-we-verify#sponsored" className="text-muted hover:text-text">Sponsored listings</Link>
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Legal</p>
          <span className="text-muted">Terms · Privacy · Cookies</span>
        </div>
      </div>
      <div className="container-page border-t border-border py-6 text-xs text-muted">
        InterviewReady provides guidance and preparation tools. It does not guarantee university admission or visa approval. University information comes from official university publications and shows when it was last verified. Always confirm details with the university before applying.
      </div>
    </footer>
  );
}

/** Floating prototype control panel: sign in as the demo student, toggle phase flags, theme, reset. */
export function PrototypePanel() {
  const s = useStore();
  const { resolvedTheme, setTheme } = useTheme();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  if (!s.hydrated) return null;
  const screens = [
    ["Landing", "/"], ["Sign in", "/auth/sign-in"], ["Course search", "/courses"],
    ["Canonical search (Manchester)", "/courses?q=computer+science&city=manchester&degree_level=postgraduate_taught&award=MSc&tuition_max=18000&intake_month=9&has_accommodation=true&ielts_overall=6.5&ielts=listening:6.0,reading:6.0,writing:6.0,speaking:6.0&sort=tuition_asc"],
    ["Empty results", "/courses?city=belfast&subject=mba&tuition_max=12000"],
    ["Universities", "/universities"], ["University detail", "/universities/university-of-northbridge"],
    ["Course detail", "/universities/irwell-valley-university/courses/msc-computer-science"],
    ["Compare", "/compare"], ["Shortlist", "/shortlist"], ["Dashboard", "/dashboard"], ["Account", "/account"],
    ["Profile wizard (P2)", "/profile"], ["AI matches (P2)", "/matches"], ["Consultancies (P2)", "/consultancies"],
    ["IELTS hub (P3)", "/prep/ielts"], ["IELTS writing result (P3)", "/prep/ielts/results/writing-demo"], ["Interview setup (P3)", "/interviews/new"],
    ["Interview report (P3)", "/interviews/demo/report"], ["PTE hub (P4)", "/prep/pte"], ["Counsellors (P4)", "/counsellors"], ["Bookings (P4)", "/bookings"],
  ] as const;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="flex h-10 items-center gap-1.5 rounded-full border border-dashed border-warning/60 bg-warning-soft px-2.5 text-xs font-semibold text-warning hover:opacity-90" aria-label="Open prototype controls">
        <FlaskConical className="size-4" /> <span className="hidden xl:inline">Prototype</span>
      </DialogTrigger>
      <SheetContent title="Prototype controls">
        <div className="flex flex-col gap-6 p-4">
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Session</h3>
            {s.user ? (
              <div className="flex items-center justify-between rounded-[12px] border border-border p-3 text-sm">
                <span>Signed in as <b>{s.user.first_name} {s.user.last_name}</b></span>
                <Button size="sm" variant="secondary" onClick={() => { s.signOut(); setOpen(false); router.push("/"); }}>Sign out</Button>
              </div>
            ) : (
              <Button onClick={() => { s.signIn(DEMO_USER, { demo: true }); setOpen(false); router.push("/dashboard"); }}>Sign in as Asha (demo student)</Button>
            )}
            <p className="text-xs text-muted">Asha: Nepal, BSc CSIT 72%, IELTS 6.5 (writing 5.5), budget £18,000. In the real sign-in flow, any number works with code 000000.</p>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Phase feature flags</h3>
            <p className="text-xs text-muted">Phase 1 is always on. Turn later phases off to see the Phase 1 launch experience.</p>
            {(Object.keys(FLAGS) as FlagKey[]).map((k) => (
              <label key={k} className="flex min-h-11 items-center justify-between gap-3 text-sm">
                <span>{FLAGS[k]} <code className="text-xs text-muted">{k}</code></span>
                <Switch checked={s.flags[k]} onCheckedChange={(v) => s.setFlag(k, v)} />
              </label>
            ))}
          </section>
          <section className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Theme</h3>
            <Button size="sm" variant="secondary" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
              {resolvedTheme === "dark" ? <Sun /> : <Moon />} {resolvedTheme === "dark" ? "Light" : "Dark"}
            </Button>
          </section>
          <section className="flex flex-col gap-1">
            <h3 className="mb-1 text-sm font-semibold">Jump to screen</h3>
            {screens.map(([label, href]) => (
              <Link key={href} href={href} onClick={() => setOpen(false)} className="rounded-md px-2 py-2 text-sm text-primary hover:bg-surface">{label}</Link>
            ))}
          </section>
          <Button variant="secondary" onClick={() => { s.resetPrototype(); setOpen(false); router.push("/"); }}><RotateCcw /> Reset all prototype data</Button>
        </div>
      </SheetContent>
    </Dialog>
  );
}
