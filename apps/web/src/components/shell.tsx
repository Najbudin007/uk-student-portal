"use client";
import * as React from "react";
import { INDEPENDENCE } from "@/lib/legal";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Home, BookOpenCheck, UserRound, ChevronDown, LogOut, Settings, Moon, Sun, Mic, FileText, Wallet } from "lucide-react";
import {
  BrandMark, Button, cn, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, Badge,
} from "@repo/ui";
import { useStore } from "@/lib/store";

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5 rounded-[10px]", className)} aria-label="InterviewReady home">
      <BrandMark />
      <span className="hidden font-display text-lg font-semibold tracking-tight sm:inline">InterviewReady</span>
    </Link>
  );
}

const NAV = [
  { href: "/interviews", label: "My interviews", match: (p: string) => p === "/interviews" || /^\/interviews\/(?!guide|new)[^/]+\/report/.test(p) },
  { href: "/interviews/guide", label: "Interview guide", match: (p: string) => p.startsWith("/interviews/guide") },
  { href: "/how-we-evaluate", label: "How we evaluate", match: (p: string) => p.startsWith("/how-we-evaluate") },
];

export function Header() {
  const { user, signOut, hydrated } = useStore();
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const inRoom = /^\/interviews\/[^/]+\/room/.test(pathname);

  if (inRoom) {
    return (
      <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur">
        <div className="container-page flex h-14 items-center gap-3"><Logo /><span className="ml-auto text-xs text-muted">Interview in progress<span className="hidden sm:inline"> — don't refresh or leave this page</span></span></div>
      </header>
    );
  }
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-bg/80 backdrop-blur-md">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-fg">Skip to content</a>
      <div className="container-page flex h-16 items-center gap-2">
        <Logo className="mr-4" />
        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
          {NAV.map((i) => (
            <Link key={i.href} href={i.href} aria-current={i.match(pathname) ? "page" : undefined}
              className={cn("inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium transition-colors duration-150", i.match(pathname) ? "bg-surface-2 text-text" : "text-muted hover:bg-surface hover:text-text")}>{i.label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          {hydrated && <button className="hidden size-10 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-text sm:grid" aria-label={resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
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
                  <DropdownMenuItem asChild><Link href="/interviews"><FileText />My interviews</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/credits"><Wallet />Credits</Link></DropdownMenuItem>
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
    { href: "/interviews", label: "Interviews", icon: FileText, match: (p: string) => p === "/interviews" || /\/report$/.test(p) },
    { href: "/interviews/guide", label: "Guide", icon: BookOpenCheck, match: (p: string) => p.startsWith("/interviews/guide") },
    { href: user ? "/me" : "/auth/sign-in", label: "Me", icon: UserRound, match: (p: string) => /^\/(me|account|profile|auth)/.test(p) },
  ];
  if (/^\/interviews\/[^/]+\/room/.test(pathname)) return null;
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="grid grid-cols-5">
        {tabs.map((t) => {
          const active = t.match(pathname);
          return (
            <li key={t.label}>
              <Link href={t.href} aria-current={active ? "page" : undefined} className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors", active ? "text-text" : "text-muted")}>
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors duration-150", active && "bg-highlight text-highlight-fg")}><t.icon className="size-5" strokeWidth={active ? 2.25 : 1.75} /></span>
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
  const { user, hydrated } = useStore();
  if (/^\/interviews\/[^/]+\/room/.test(pathname)) return null;
  const columns = [
    { title: "Practise", links: [
      ["/interviews/new?type=uk_pre_cas_recorded", "Pre-CAS interview"],
      ["/interviews/new?type=uk_credibility_live", "Credibility interview"],
      ["/interviews/new?type=uk_ukvi_credibility", "UKVI interview"],
    ] },
    { title: "Learn", links: [["/interviews/guide", "Interview guide"], ["/how-we-evaluate", "How we evaluate answers"]] },
    { title: "Account", links: [hydrated && user ? ["/dashboard", "Dashboard"] : ["/auth/sign-in", "Sign in"], ["/credits", "Credits"], ["/account", "Settings"]] },
  ] as const;
  return (
    <footer className="dark relative isolate mt-24 overflow-hidden bg-[#0e1736] pb-24 text-text lg:pb-0">
      {/* Background: the dotted notepad from the hero, fading up, and the wordmark set huge as a watermark. */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(rgb(255_255_255/0.08)_1.2px,transparent_1.2px)] [background-size:24px_24px] [mask-image:linear-gradient(to_top,black,transparent_70%)]" />

      <div className="container-page flex flex-col gap-14 pb-10 pt-16 sm:pt-20">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_2fr]">
          <div className="flex flex-col items-start gap-5">
            <div className="flex items-center gap-3"><span className="text-white"><Logo /></span><Badge tone="unknown" icon={false}>Beta</Badge></div>
            <p className="max-w-sm text-lg text-white/70">Mock Pre-CAS, credibility and UKVI interviews, with a report that quotes your own words back to you.</p>
            <Button asChild className="bg-highlight text-highlight-fg shadow-none hover:bg-highlight/90"><Link href="/interviews/new"><Mic /> Start a mock interview</Link></Button>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {columns.map((c) => (
              <div key={c.title} className="flex flex-col gap-3">
                <p className="text-sm font-medium text-white">{c.title}</p>
                <ul className="flex flex-col gap-2.5 text-sm">
                  {c.links.map(([href, label]) => <li key={href}><Link href={href} className="text-white/60 transition-colors hover:text-white">{label}</Link></li>)}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-4 border-t border-white/10 pt-8 text-xs leading-relaxed text-white/55 md:flex-row md:items-start md:justify-between md:gap-10">
          <p className="max-w-3xl">
            {INDEPENDENCE} InterviewReady is a practice tool. Scores and feedback are AI estimates to help you prepare. They do not predict or guarantee the outcome of any university, Pre-CAS or UKVI interview, admission or visa decision. Visa figures link to GOV.UK and show when we last checked them.
          </p>
          <p className="shrink-0">© {new Date().getFullYear()} InterviewReady</p>
        </div>
      </div>
      {/* The wordmark set edge to edge as a watermark, cropped by the bottom of the page. */}
      <p aria-hidden className="pointer-events-none -mb-[0.2em] select-none whitespace-nowrap text-center font-display text-[12.4vw] font-semibold leading-[0.9] tracking-[-0.05em] text-white/[0.05] xl:text-[11rem]">InterviewReady</p>
    </footer>
  );
}
