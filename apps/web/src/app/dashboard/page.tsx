"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Bell, CalendarClock, Heart, Search, Sparkles, BookOpenCheck, Mic, CalendarDays, Clock } from "lucide-react";
import { Badge, Button, Card, ProgressRing, ScoreBar, SectionHeading, EmptyState, AIGuidanceCard, cn } from "@repo/ui";
import { CourseCard, SignInGate, courseHref, EnglishStatusLine } from "@/components/domain";
import { useAllShortlistItems, useStore, snapshotOf } from "@/lib/store";
import { itemByCourseId, parseSearch, searchCourses } from "@/lib/search";
import { dateLong, daysUntil, money, relativeDays } from "@/lib/format";
import { getMatches } from "@/lib/mock-ai/matching";
import { useMockAI } from "@/lib/mock-ai/client";
import { IELTS_PROGRESS } from "@/lib/mock-ai/ielts";
import { completeness } from "@/lib/profile";

export default function Dashboard() {
  return <SignInGate reason="see your dashboard"><DashboardInner /></SignInGate>;
}

function DashboardInner() {
  const s = useStore();
  const u = s.user!;
  const items = useAllShortlistItems();
  const { pct, missing } = completeness(u);
  const withMeta = items.map((i) => ({ i, it: itemByCourseId(i.course_id) })).filter((x) => x.it);
  const deadlines = withMeta.filter((x) => x.it!.intake?.application_deadline && daysUntil(x.it!.intake.application_deadline) >= 0 && daysUntil(x.it!.intake.application_deadline) <= 60)
    .sort((a, b) => a.it!.intake!.application_deadline!.localeCompare(b.it!.intake!.application_deadline!));
  const changed = withMeta.filter((x) => { const n = snapshotOf(x.i.course_id); return n.tuition_minor !== x.i.snapshot.tuition_minor || n.deadline !== x.i.snapshot.deadline || n.ielts_overall !== x.i.snapshot.ielts_overall; });
  const ieltsTarget = Math.max(0, ...withMeta.map((x) => x.it!.english.ielts?.overall ?? 0));
  const writingTarget = Math.max(0, ...withMeta.map((x) => x.it!.english.ielts?.components.writing ?? 0));
  const next = missing[0];
  const hour = 9;

  return (
    <div className="container-page flex flex-col gap-8 py-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <ProgressRing value={pct} size={72} />
        <div className="flex-1">
          <h1 className="text-2xl font-semibold">{hour < 12 ? "Good morning" : "Hello"}, {u.first_name}</h1>
          <p className="text-muted">Your profile is {pct}% complete.</p>
        </div>
      </section>

      <Card className="flex flex-col gap-3 border-primary/30 bg-primary-soft/40 p-5 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Next best step</p>
          {next ? <p className="mt-1 text-lg font-semibold">Add your {next.field.toLowerCase()} to {next.unlocks}</p>
            : deadlines[0] ? <p className="mt-1 text-lg font-semibold">Apply to {deadlines[0].it!.course.award} {deadlines[0].it!.course.title} — deadline {relativeDays(deadlines[0].it!.intake!.application_deadline!)}</p>
            : <p className="mt-1 text-lg font-semibold">Practise your Pre-CAS interview for your top course</p>}
        </div>
        <Button asChild><Link href={next?.href ?? (deadlines[0] ? courseHref(deadlines[0].it!) : "/interviews/new")}>{next ? `Add ${next.field.toLowerCase()}` : deadlines[0] ? "View course" : "Start practice"} <ArrowRight /></Link></Button>
      </Card>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-8">
          <section>
            <SectionHeading title="Upcoming deadlines" action={<Link href="/shortlist" className="text-sm font-medium text-primary hover:underline">Shortlist</Link>} />
            {deadlines.length === 0 ? <EmptyState icon={CalendarClock} title="No deadlines in the next 60 days" body="Deadlines from your shortlist appear here." /> : (
              <ul className="flex flex-col divide-y divide-border rounded-[12px] border border-border">
                {deadlines.map(({ i, it }) => {
                  const d = daysUntil(it!.intake!.application_deadline!);
                  return (
                    <li key={i.id} className="flex items-center gap-3 p-3">
                      <div className={cn("grid w-14 shrink-0 place-items-center rounded-[8px] py-1 text-center", d <= 14 ? "bg-warning-soft text-warning" : "bg-surface")}>
                        <span className="text-lg font-semibold leading-none">{d}</span><span className="text-[10px] uppercase">days</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link href={courseHref(it!)} className="block truncate font-medium hover:underline">{it!.course.award} {it!.course.title}</Link>
                        <span className="text-sm text-muted">{it!.university.name} · {dateLong(it!.intake!.application_deadline!)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {s.flags["phase2.matching"] && <MatchesPreview />}

          <section>
            <SectionHeading title="Recently viewed" />
            {s.recent.length === 0 ? <p className="text-sm text-muted">Courses you open will appear here.</p> : (
              <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
                {s.recent.map((id) => itemByCourseId(id)).filter(Boolean).slice(0, 8).map((it) => <div key={it!.course.id} className="w-80 shrink-0 snap-start"><CourseCard item={it!} dense /></div>)}
              </div>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          <Card className="p-4">
            <h2 className="flex items-center gap-2 font-semibold"><Heart className="size-4" />Your shortlist</h2>
            <p className="mt-2 text-3xl font-semibold">{items.length}</p>
            <p className="text-sm text-muted">{deadlines[0] ? `Next deadline ${relativeDays(deadlines[0].it!.intake!.application_deadline!)}` : "No upcoming deadlines"}</p>
            {changed.length > 0 && <Badge tone="stale" className="mt-2">{changed.length} changed since you saved</Badge>}
            <Button asChild variant="secondary" className="mt-3 w-full"><Link href="/shortlist">Open shortlist</Link></Button>
          </Card>
          <Card className="p-4">
            <h2 className="flex items-center gap-2 font-semibold"><Search className="size-4" />Saved searches</h2>
            {s.savedSearches.length === 0 ? <p className="mt-2 text-sm text-muted">Save a search to get alerts when new courses match.</p> : (
              <ul className="mt-2 flex flex-col divide-y divide-border">
                {s.savedSearches.slice(0, 3).map((ss) => {
                  const r = searchCourses(parseSearch(new URLSearchParams(ss.query)));
                  const fresh = r.total ? searchCourses({ ...parseSearch(new URLSearchParams(ss.query)), page: 1 }).items.filter((i) => i.published_at > ss.last_seen_at).length : 0;
                  return (
                    <li key={ss.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                      <Link href={`/courses?${ss.query}`} onClick={() => s.markSearchSeen(ss.id)} className="min-w-0 truncate font-medium hover:underline">{ss.name}</Link>
                      {fresh > 0 ? <Badge tone="primary" icon={false}>{fresh} new</Badge> : <span className="text-muted">{r.total}</span>}
                    </li>
                  );
                })}
              </ul>
            )}
            <Link href="/saved-searches" className="mt-2 inline-block text-sm font-medium text-primary hover:underline">All saved searches</Link>
          </Card>
          {s.flags["phase3.ielts"] && (
            <Card className="p-4">
              <h2 className="flex items-center gap-2 font-semibold"><BookOpenCheck className="size-4" />IELTS progress</h2>
              <p className="mb-3 text-xs text-muted">Estimated bands vs your shortlist's highest requirement{ieltsTarget ? ` (${ieltsTarget.toFixed(1)}, writing ${writingTarget.toFixed(1)})` : ""}</p>
              <div className="flex flex-col gap-3">
                {IELTS_PROGRESS.skills.map((sk) => <ScoreBar key={sk.skill} label={sk.skill[0]!.toUpperCase() + sk.skill.slice(1)} value={sk.estimate} max={9} target={sk.skill === "writing" ? writingTarget || undefined : ieltsTarget ? Math.max(0, ieltsTarget - 0.5) : undefined} display={sk.estimate.toFixed(1)} />)}
              </div>
              <Button asChild variant="secondary" className="mt-3 w-full"><Link href="/prep/ielts/writing">Practise writing</Link></Button>
            </Card>
          )}
          {s.flags["phase3.interview"] && (
            <Card className="flex flex-col gap-2 p-4">
              <h2 className="flex items-center gap-2 font-semibold"><Mic className="size-4" />Interview readiness</h2>
              <p className="text-sm text-muted">Last practice: Pre-CAS · 68/100</p>
              <Button asChild variant="secondary"><Link href="/interviews">See interview practice</Link></Button>
            </Card>
          )}
          {s.flags["phase4.booking"] && (
            <Card className="flex flex-col gap-2 p-4">
              <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="size-4" />Upcoming session</h2>
              <p className="text-sm"><b>Pre-CAS mock interview</b> with Sabina Shrestha</p>
              <p className="flex items-center gap-1 text-sm text-muted"><Clock className="size-4" />Sat 8 Nov · 4:00 pm Kathmandu time</p>
              <Button asChild variant="secondary"><Link href="/bookings">Bookings</Link></Button>
            </Card>
          )}
          <Card id="notifications" className="scroll-mt-24 p-4">
            <h2 className="flex items-center gap-2 font-semibold"><Bell className="size-4" />Notifications</h2>
            <ul className="mt-2 flex flex-col gap-3 text-sm">
              {changed[0] && <li><b>Tuition changed</b> for {changed[0].it!.course.title} at {changed[0].it!.university.name}: now {money(changed[0].it!.tuition?.amount_minor ?? 0)}.<span className="block text-xs text-muted">Today</span></li>}
              {deadlines[0] && <li><b>Deadline reminder:</b> {deadlines[0].it!.course.title} closes {relativeDays(deadlines[0].it!.intake!.application_deadline!)}.<span className="block text-xs text-muted">Yesterday</span></li>}
              {s.flags["phase3.ielts"] && <li><b>Writing feedback ready</b> — estimated band 6.0.<span className="block text-xs text-muted">2 days ago</span></li>}
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function MatchesPreview() {
  const { user } = useStore();
  const { data, loading } = useMockAI(() => getMatches(user!), [user?.id]);
  return (
    <section>
      <SectionHeading title="Your matches" action={<Link href="/matches" className="text-sm font-medium text-primary hover:underline">See all</Link>} />
      {loading || !data ? <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-40 animate-pulse rounded-[12px] bg-surface" />)}</div> : (
        <div className="grid gap-3 sm:grid-cols-3">
          {data.matches.slice(0, 3).map((m) => (
            <Card key={m.id} className="flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between"><Badge tone={m.band === "strong" ? "meets" : m.band === "possible" ? "primary" : "gap"} icon={false}>{m.band[0]!.toUpperCase() + m.band.slice(1)} · {m.score}</Badge><EnglishStatusLine status={m.eligibility.items.find((i) => i.kind === "english")?.status === "gap" ? "gap" : undefined} /></div>
              <Link href={courseHref(m.item)} className="font-semibold hover:underline">{m.item.course.award} {m.item.course.title}</Link>
              <span className="text-sm text-muted">{m.item.university.name}</span>
              <p className="mt-auto flex gap-1.5 text-xs text-ai"><Sparkles className="mt-0.5 size-3.5 shrink-0" />{m.why_match[0]}</p>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
