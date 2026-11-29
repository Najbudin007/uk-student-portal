"use client";
import * as React from "react";
import { INDEPENDENCE } from "@/lib/legal";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Home, BookOpenCheck, UserRound, ChevronDown, LogOut, Settings, FlaskConical, Moon, Sun, RotateCcw, Mic, FileText } from "lucide-react";
import {
  Button, cn, Dialog, DialogTrigger, SheetContent, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, Switch, Badge,
} from "@repo/ui";
import { FLAGS, useStore, type FlagKey } from "@/lib/store";

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2 font-semibold tracking-tight", className)} aria-label="InterviewReady home">
      <span className="grid size-8 place-items-center rounded-[9px] bg-gradient-to-br from-primary to-ai text-primary-fg shadow-sm"><Mic className="size-4" strokeWidth={2.5} /></span>
      <span className="hidden text-lg sm:inline">InterviewReady</span>
    </Link>
  );
}

const NAV = [
  { href: "/interviews/new", label: "Start mock interview", match: (p: string) => p.startsWith("/interviews/new") },
  { href: "/interviews", label: "My reports", match: (p: string) => p === "/interviews" || /^\/interviews\/(?!demo|guide|new)[^/]+\/report/.test(p) },
  { href: "/interviews/guide", label: "Interview guide", match: (p: string) => p.startsWith("/interviews/guide") },
  { href: "/interviews/demo/report", label: "Sample report", match: (p: string) => p.startsWith("/interviews/demo") },
];

export function Header() {
  const { user, signOut, flags, hydrated } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const inRoom = pathname.startsWith("/interviews/session");

  if (inRoom) {
    return (
      <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur">
        <div className="container-page flex h-14 items-center gap-3"><Logo /><span className="ml-auto text-xs text-muted">Interview in progress<span className="hidden sm:inline"> — don't refresh or leave this page</span></span></div>
      </header>
    );
  }
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-fg">Skip to content</a>
      <div className="container-page flex h-16 items-center gap-2">
        <Logo className="mr-4" />
        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
          {NAV.slice(1).map((i) => (
            <Link key={i.href} href={i.href} aria-current={i.match(pathname) ? "page" : undefined}
              className={cn("inline-flex h-10 items-center rounded-md px-3 text-sm font-medium hover:bg-surface", i.match(pathname) ? "text-primary" : "text-text")}>{i.label}</Link>
          ))}
          {flags["phase2.directory"] && <Link href="/courses" className="inline-flex h-10 items-center rounded-md px-3 text-sm font-medium hover:bg-surface">Courses</Link>}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <PrototypePanel />
          {hydrated && <button className="hidden size-10 place-items-center rounded-md hover:bg-surface sm:grid" aria-label={resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
            {resolvedTheme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </button>}
          {hydrated && user ? (
            <>
              <Button asChild size="sm" className="hidden md:inline-flex"><Link href="/interviews/new"><Mic /> New interview</Link></Button>
              <DropdownMenu>
                <DropdownMenuTrigger className="flex h-10 items-center gap-1 rounded-full pl-1 pr-2 hover:bg-surface" aria-label="Account menu">
                  <span className="grid size-8 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary">{user.first_name[0]}{user.last_name[0]}</span>
                  <ChevronDown className="size-4 text-muted" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>{user.first_name} {user.last_name}</DropdownMenuLabel>
                  <DropdownMenuItem asChild><Link href="/dashboard"><Home />Dashboard</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/interviews"><FileText />My reports</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/account"><Settings />Settings</Link></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={async () => { await signOut(); window.location.assign("/"); }}><LogOut />Sign out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : hydrated ? (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex"><Link href="/auth/sign-in">Sign in</Link></Button>
              <Button asChild size="sm"><Link href="/interviews/new">Try a mock interview</Link></Button>
            </>
          ) : <div className="h-9 w-32" />}
        </div>
      </div>
    </header>
  );
}

export function BottomTabs() {
  const pathname = usePathname();
  const { user } = useStore();
  const tabs = [
    { href: user ? "/dashboard" : "/", label: "Home", icon: Home, match: (p: string) => p === "/" || p.startsWith("/dashboard") },
    { href: "/interviews/new", label: "Practise", icon: Mic, match: (p: string) => p.startsWith("/interviews/new") },
    { href: "/interviews", label: "Reports", icon: FileText, match: (p: string) => p === "/interviews" || /\/report$/.test(p) },
    { href: "/interviews/guide", label: "Guide", icon: BookOpenCheck, match: (p: string) => p.startsWith("/interviews/guide") },
    { href: user ? "/me" : "/auth/sign-in", label: "Me", icon: UserRound, match: (p: string) => /^\/(me|account|profile|auth)/.test(p) },
  ];
  if (pathname.startsWith("/interviews/session") || /^\/prep\/(ielts|pte)\/(writing|reading|speaking|task)/.test(pathname)) return null;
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
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Footer() {
  const pathname = usePathname();
  if (pathname.startsWith("/interviews/session")) return null;
  return (
    <footer className="mt-16 border-t border-border bg-surface pb-24 lg:pb-0">
      <div className="container-page grid gap-8 py-10 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="text-muted">Realistic AI mock interviews for students applying to UK universities.</p>
          <Badge tone="stale" icon={false} className="self-start">Prototype</Badge>
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Practise</p>
          <Link href="/interviews/new?type=uk_pre_cas_recorded" className="text-muted hover:text-text">Pre-CAS video interview</Link>
          <Link href="/interviews/new?type=uk_credibility_live" className="text-muted hover:text-text">Live credibility interview</Link>
          <Link href="/interviews/new?type=uk_ukvi_credibility" className="text-muted hover:text-text">UKVI credibility interview</Link>
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Learn</p>
          <Link href="/interviews/guide" className="text-muted hover:text-text">Interview guide & questions</Link>
          <Link href="/interviews/demo/report" className="text-muted hover:text-text">Sample report</Link>
          <Link href="/how-we-verify#ai" className="text-muted hover:text-text">How our AI works</Link>
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Coming next</p>
          <span className="text-muted">IELTS & PTE practice</span>
          <span className="text-muted">University & course comparison</span>
        </div>
      </div>
      <div className="container-page border-t border-border py-6 text-xs text-muted">
        {INDEPENDENCE} InterviewReady is a practice tool. Scores and feedback are AI estimates to help you prepare. They do not predict or guarantee the outcome of any university, Pre-CAS or UKVI interview, admission or visa decision. Visa facts link to GOV.UK and show when we last checked them.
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
    ["Landing", "/"], ["Dashboard", "/dashboard"], ["Interview setup", "/interviews/new"], ["Interview setup — live credibility", "/interviews/new?type=uk_credibility_live"],
    ["My reports", "/interviews"], ["Sample report", "/interviews/demo/report"], ["Interview guide", "/interviews/guide"], ["Sign in", "/auth/sign-in"],
    ["Course search (P2)", "/courses"], ["IELTS hub (P2)", "/prep/ielts"], ["PTE hub (P2)", "/prep/pte"],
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
                <Button size="sm" variant="secondary" onClick={async () => { await s.signOut(); setOpen(false); window.location.assign("/"); }}>Sign out</Button>
              </div>
            ) : (
              <Button asChild onClick={() => setOpen(false)}><Link href="/auth/sign-in">Sign in</Link></Button>
            )}
            <p className="text-xs text-muted">Sign-in is real: accounts are stored in the database. Until an SMS provider is connected, use a test number (+977 9800000001–3) with code 000000.</p>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Phase feature flags</h3>
            <p className="text-xs text-muted">The AI mock interview is the Phase 1 core. Phase 2 features are off by default; switch them on to preview them.</p>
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
