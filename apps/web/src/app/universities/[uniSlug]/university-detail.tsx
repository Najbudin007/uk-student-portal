"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, MapPin, Users, Globe2, Trophy, CalendarDays, Search } from "lucide-react";
import { Badge, Button, Card, Tabs, TabsList, TabsTrigger, TabsContent, Stat, NativeSelect, Input, DisclaimerNote, EmptyState } from "@repo/ui";
import { Breadcrumbs, CourseCard, FactMeta, UniLogo } from "@/components/domain";
import { ReportDialog } from "@/components/report-dialog";
import { universityBySlug, DEGREE_LEVEL_LABEL } from "@/lib/mock/data";
import { ALL_ITEMS } from "@/lib/search";
import { ACCOM_TYPE_LABEL, dateLong, money, MONTHS_LONG, UNI_TYPE_LABEL } from "@/lib/format";

const TABS = ["overview", "courses", "fees", "accommodation", "scholarships", "sources"] as const;

export function UniversityDetail({ slug }: { slug: string }) {
  const u = universityBySlug(slug)!;
  const sp = useSearchParams();
  const router = useRouter();
  const tab = (TABS as readonly string[]).includes(sp.get("tab") ?? "") ? sp.get("tab")! : "overview";
  const items = ALL_ITEMS.filter((i) => i.university.slug === slug);
  const [level, setLevel] = React.useState("");
  const [intake, setIntake] = React.useState("");
  const [q, setQ] = React.useState("");
  const filtered = items.filter((i) => (!level || i.course.degree_level === level) && (!intake || i.intakes.some((x) => x.month === +intake)) && (!q || `${i.course.award} ${i.course.title}`.toLowerCase().includes(q.toLowerCase())));
  const fees = items.map((i) => i.tuition?.amount_minor).filter((x): x is number => !!x);
  const levels = [...new Set(items.map((i) => i.course.degree_level))];
  const sources = [
    ...u.rankings.map((r) => ({ label: `Ranking: ${r.publisher} ${r.year} (sample)`, url: r.source_url, at: "2026-09-01T00:00:00Z" })),
    ...u.accommodation.map((a) => ({ label: `Accommodation: ${a.name}`, url: a.provenance.source_url, at: a.provenance.verified_at })),
    ...u.scholarships.map((s) => ({ label: `Scholarship: ${s.name}`, url: s.provenance.source_url, at: s.provenance.verified_at })),
    { label: `Living costs guidance: ${u.city}`, url: u.living_cost_guidance.source_url, at: u.living_cost_guidance.verified_at },
  ];

  return (
    <div className="container-page pb-28 lg:pb-8">
      <div className="pt-4"><Breadcrumbs items={[{ href: "/universities", label: "Universities" }, { label: u.name }]} /></div>
      <header className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center">
        <UniLogo logo={u.logo} name={u.name} size={64} />
        <div className="flex-1">
          <h1 className="text-2xl font-semibold sm:text-3xl">{u.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
            <span className="inline-flex items-center gap-1"><MapPin className="size-4" />{u.city}, {u.nation}</span>
            <span>{UNI_TYPE_LABEL[u.type]}</span>
            {u.rankings[0] && <span className="inline-flex items-center gap-1"><Trophy className="size-4" />#{u.rankings[0].rank} · {u.rankings[0].publisher} {u.rankings[0].year} <Badge tone="unknown" icon={false}>sample</Badge></span>}
          </p>
        </div>
        <Button asChild variant="secondary"><a href={u.website_url} target="_blank" rel="noopener nofollow">Official website <ExternalLink /></a></Button>
      </header>

      <div className="no-scrollbar -mx-4 flex gap-6 overflow-x-auto border-y border-border px-4 py-4">
        <Stat label="Students" value={u.student_population.toLocaleString("en-GB")} />
        <Stat label="International" value={`${u.international_pct}%`} />
        <Stat label="Courses" value={items.length} />
        <Stat label="Tuition / year" value={fees.length ? `${money(Math.min(...fees))}–${money(Math.max(...fees))}` : "—"} sub="2027/28" />
        <Stat label="Intakes" value={[...new Set(items.flatMap((i) => i.intakes.map((x) => x.month)))].sort((a, b) => a - b).map((m) => MONTHS_LONG[m - 1]!.slice(0, 3)).join(", ")} />
        <Stat label="Founded" value={u.founded} />
      </div>

      <Tabs value={tab} onValueChange={(v) => router.replace(`/universities/${slug}?tab=${v}`, { scroll: false })} className="mt-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="courses">Courses ({items.length})</TabsTrigger>
          <TabsTrigger value="fees">Fees & costs</TabsTrigger>
          <TabsTrigger value="accommodation">Accommodation</TabsTrigger>
          <TabsTrigger value="scholarships">Scholarships</TabsTrigger>
          <TabsTrigger value="sources">Sources</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid grid-cols-1 gap-6 py-6 lg:grid-cols-[1fr_320px]">
          <div className="flex max-w-[680px] flex-col gap-4">
            <p className="leading-relaxed">{u.overview}</p>
            <h2 className="text-lg font-semibold">Campus</h2>
            {u.campuses.map((c) => (
              <Card key={c.name} className="flex items-center gap-3 p-4">
                <MapPin className="size-5 text-primary" />
                <div className="flex-1"><p className="font-medium">{c.name}</p><p className="text-sm text-muted">{c.city} {c.postcode}</p></div>
                <a className="text-sm font-medium text-primary hover:underline" href={`https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lng}#map=15/${c.lat}/${c.lng}`} target="_blank" rel="noopener nofollow">Map ↗</a>
              </Card>
            ))}
            {u.general_english && (
              <Card className="p-4">
                <p className="text-sm font-semibold">General guidance from the university</p>
                <p className="text-sm text-muted">Most courses ask for IELTS {u.general_english.overall.toFixed(1)} with {u.general_english.min_component.toFixed(1)} in each skill. Always check the course page — course requirements take priority.</p>
                <FactMeta p={u.general_english.provenance} className="mt-2" />
              </Card>
            )}
          </div>
          <aside className="flex flex-col gap-3">
            <Card className="flex flex-col gap-3 p-4">
              <p className="flex items-center gap-2 text-sm"><Users className="size-4 text-muted" />{u.student_population.toLocaleString("en-GB")} students</p>
              <p className="flex items-center gap-2 text-sm"><Globe2 className="size-4 text-muted" />{u.international_pct}% international</p>
              <p className="flex items-center gap-2 text-sm"><CalendarDays className="size-4 text-muted" />Founded {u.founded}</p>
              <Button onClick={() => router.replace(`/universities/${slug}?tab=courses`)}>Browse {items.length} courses</Button>
            </Card>
            <ReportDialog subject={u.name} />
          </aside>
        </TabsContent>

        <TabsContent value="courses" className="py-6">
          <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_200px_200px]">
            <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" /><Input aria-label="Search courses at this university" placeholder="Search courses" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <NativeSelect aria-label="Degree level" value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="">All levels</option>
              {levels.map((l) => <option key={l} value={l}>{DEGREE_LEVEL_LABEL[l]}</option>)}
            </NativeSelect>
            <NativeSelect aria-label="Intake" value={intake} onChange={(e) => setIntake(e.target.value)}>
              <option value="">Any intake</option><option value="1">January</option><option value="5">May</option><option value="9">September</option>
            </NativeSelect>
          </div>
          {filtered.length ? <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">{filtered.map((i) => <CourseCard key={i.course.id} item={i} />)}</div>
            : <EmptyState title="No courses match" body="Try another level or intake." />}
        </TabsContent>

        <TabsContent value="fees" className="max-w-[680px] py-6">
          <p className="mb-4 text-sm text-muted">International tuition for 2027/28 entry. See each course for the exact fee, deposit and extra costs.</p>
          <ul className="divide-y divide-border rounded-[12px] border border-border">
            {[...items].sort((a, b) => (a.tuition?.amount_minor ?? 1e12) - (b.tuition?.amount_minor ?? 1e12)).map((i) => (
              <li key={i.course.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <Link href={`/universities/${slug}/courses/${i.course.slug}`} className="font-medium hover:underline">{i.course.award} {i.course.title}</Link>
                <span className="shrink-0 tabular-nums">{i.tuition ? `${money(i.tuition.amount_minor)} / year` : <span className="text-muted">Not published</span>}</span>
              </li>
            ))}
          </ul>
          <Card className="mt-4 p-4">
            <p className="text-sm font-semibold">Living costs in {u.city} (excluding rent)</p>
            <p className="text-lg font-semibold">{money(u.living_cost_guidance.amount_minor)} / month <Badge tone="unknown" icon={false}>Estimate</Badge></p>
            <p className="text-xs text-muted">Guidance updated {dateLong(u.living_cost_guidance.verified_at)}</p>
          </Card>
        </TabsContent>

        <TabsContent value="accommodation" className="py-6">
          {u.accommodation.length === 0 ? (
            <EmptyState title="No university accommodation listed" body={`${u.short_name} doesn't list its own accommodation. Most students rent privately in ${u.city}. Budget around £150–£220 a week.`} />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {u.accommodation.map((a) => (
                <Card key={a.id} className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div><p className="font-semibold">{a.name}</p><p className="text-sm text-muted">{ACCOM_TYPE_LABEL[a.type]} · {a.distance_text}</p></div>
                    {a.bills_included && <Badge icon={false}>Bills included</Badge>}
                  </div>
                  <ul className="divide-y divide-border text-sm">
                    {a.room_types.map((r) => (
                      <li key={r.room_type} className="flex justify-between py-2"><span>{r.room_type}</span><span className="tabular-nums"><b>{money(r.weekly_minor)}</b>/week · {r.contract_weeks} wks</span></li>
                    ))}
                  </ul>
                  <FactMeta p={a.provenance} />
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="scholarships" className="grid gap-3 py-6 md:grid-cols-2">
          {u.scholarships.map((s) => (
            <Card key={s.id} className="flex flex-col gap-2 p-4">
              <p className="font-semibold">{s.name}</p>
              <p className="text-lg font-semibold text-primary">{s.amount_text}</p>
              <p className="text-sm text-muted">{s.is_automatic ? "Automatic — no separate application" : `Apply by ${s.deadline ? dateLong(s.deadline) : "see website"}`}</p>
              <p className="text-sm text-muted">For: {s.degree_levels.map((l) => DEGREE_LEVEL_LABEL[l]).join(", ")}{s.eligible_nationalities ? ` · students from ${s.eligible_nationalities.join(", ")}` : " · all international students"}</p>
              <FactMeta p={s.provenance} />
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="sources" className="max-w-[680px] py-6">
          <p className="mb-3 text-sm text-muted">Every fact on this page links to where it came from. Course-level fees and requirements are listed on each course page.</p>
          <ul className="divide-y divide-border rounded-[12px] border border-border text-sm">
            {sources.map((s) => (
              <li key={s.label} className="flex items-center justify-between gap-3 p-3">
                <span>{s.label}</span>
                <span className="shrink-0 text-muted">{dateLong(s.at)} · <a href={s.url} target="_blank" rel="noopener nofollow" className="text-primary hover:underline">Source ↗</a></span>
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
      <DisclaimerNote className="py-4">Sample data for prototype only. Always confirm details with the university before applying.</DisclaimerNote>
    </div>
  );
}
