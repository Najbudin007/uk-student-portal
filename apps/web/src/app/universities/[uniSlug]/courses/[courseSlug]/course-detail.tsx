"use client";
import * as React from "react";
import Link from "next/link";
import { ExternalLink, Clock, GraduationCap, CalendarDays, PoundSterling, Languages, MapPin, Mic, Briefcase } from "lucide-react";
import { AIGuidanceCard, Badge, Button, Card, DisclaimerNote, NativeSelect, Banner, cn } from "@repo/ui";
import { Breadcrumbs, CompareToggle, EligibilityChecklist, FactMeta, ShortlistButton, UniLogo, VerifiedTag } from "@/components/domain";
import { ReportDialog } from "@/components/report-dialog";
import { courseById, universityBySlug, DEGREE_LEVEL_LABEL } from "@/lib/mock/data";
import { costEstimate, eligibility } from "@/lib/eligibility";
import { cap, dateLong, durationText, ieltsText, intakeLabel, money, moneyWithPeriod, pteText, relativeDays, STUDY_MODE_LABEL, daysUntil } from "@/lib/format";
import { useStore } from "@/lib/store";
import { courseGuidance } from "@/lib/mock-ai/guidance";
import { useMockAI } from "@/lib/mock-ai/client";

const SECTIONS = [
  ["overview", "Overview"], ["requirements", "Entry requirements"], ["fees", "Fees & costs"], ["intakes", "Intakes & deadlines"],
  ["accommodation", "Accommodation"], ["scholarships", "Scholarships"], ["modules", "Modules"], ["careers", "Careers"], ["sources", "Sources"],
] as const;

const TEST_LABEL = { ielts_academic: "IELTS Academic", ielts_ukvi: "IELTS for UKVI", pte_academic: "PTE Academic", toefl_ibt: "TOEFL iBT", duolingo: "Duolingo" } as const;

export function CourseDetail({ courseId }: { courseId: string }) {
  const c = courseById(courseId)!;
  const u = universityBySlug(c.university_slug)!;
  const store = useStore();
  React.useEffect(() => { if (store.hydrated) store.markViewed(c.id); }, [store.hydrated, c.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = <T extends { provenance: { status: string } }>(xs: T[]) => xs.filter((x) => x.provenance.status !== "unverified");
  const fees = shown(c.fees);
  const tuition = fees.find((f) => f.type === "tuition_international");
  const english = shown(c.requirements.english);
  const ielts = english.find((e) => e.test === "ielts_academic");
  const pte = english.find((e) => e.test === "pte_academic");
  const intakes = shown(c.intakes);
  const openIntakes = intakes.filter((i) => !i.application_deadline || i.application_deadline >= "2026-11-04");
  const next = openIntakes[0];
  const scholarships = u.scholarships.filter((s) => c.scholarship_ids.includes(s.id));
  const title = `${c.award} ${c.title}`;

  const [accId, setAccId] = React.useState(u.accommodation[0]?.id ?? "");
  const [room, setRoom] = React.useState(1);
  const acc = u.accommodation.find((a) => a.id === accId);
  const cost = costEstimate(c, u, { accommodation: acc, room });
  const elig = store.user ? eligibility(c, u, store.user) : null;

  const allProv = [
    ...fees.map((f) => ({ label: `Fee: ${f.type.replace(/_/g, " ")}`, p: f.provenance })),
    ...english.map((e) => ({ label: `English: ${TEST_LABEL[e.test]}`, p: e.provenance })),
    ...c.requirements.academic.map((a) => ({ label: `Academic${a.source_country ? ` (${a.source_country})` : ""}`, p: a.provenance })),
    ...intakes.map((i) => ({ label: `Intake ${intakeLabel(i.month, i.year)}`, p: i.provenance })),
  ];

  return (
    <div className="container-page pb-32 lg:pb-10">
      <div className="pt-4"><Breadcrumbs items={[{ href: "/universities", label: "Universities" }, { href: `/universities/${u.slug}`, label: u.name }, { label: title }]} /></div>

      <header className="flex flex-col gap-4 py-6">
        <div className="flex items-start gap-3">
          <UniLogo logo={u.logo} name={u.name} size={48} />
          <div className="min-w-0 flex-1">
            <Link href={`/universities/${u.slug}`} className="text-sm text-muted hover:underline">{u.name}</Link>
            <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
            <p className="mt-1 flex items-center gap-1 text-muted"><MapPin className="size-4" />{c.campus.name}, {u.city}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge icon={false}>{DEGREE_LEVEL_LABEL[c.degree_level]}</Badge>
          {scholarships.length > 0 && <Badge tone="primary" icon={false}>Scholarship</Badge>}
          {c.has_placement && <Badge icon={false}>Placement year</Badge>}
          {u.accommodation.length > 0 && <Badge icon={false}>Accommodation</Badge>}
        </div>
        <div className="hidden flex-wrap items-center gap-2 lg:flex">
          <ShortlistButton courseId={c.id} label={title} variant="button" />
          <Card className="px-3"><CompareToggle courseId={c.id} /></Card>
          <Button asChild variant="ghost"><a href={c.course_url} target="_blank" rel="noopener nofollow">Official course page <ExternalLink /></a></Button>
        </div>
      </header>

      {/* Key-facts strip: scrolls horizontally on mobile (10 §4). */}
      <dl className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-6">
        {[
          { icon: Clock, k: "Duration", v: durationText(c.duration_months), s: STUDY_MODE_LABEL[c.study_mode] },
          { icon: CalendarDays, k: "Next intake", v: next ? intakeLabel(next.month, next.year) : "None open", s: next?.application_deadline ? `Apply by ${dateLong(next.application_deadline)}` : undefined },
          { icon: PoundSterling, k: "Tuition / year", v: tuition ? money(tuition.amount_minor) : "Not published", s: tuition?.provenance.academic_year },
          { icon: Languages, k: "IELTS", v: ielts ? ielts.overall.toFixed(1) : "—", s: ielts ? `${Math.min(...Object.values(ielts.components)).toFixed(1)} each` : "See requirements" },
          { icon: Languages, k: "PTE", v: pte ? String(pte.overall) : "—", s: pte ? `${Math.min(...Object.values(pte.components))} each` : undefined },
          { icon: GraduationCap, k: "Award", v: c.award, s: DEGREE_LEVEL_LABEL[c.degree_level] },
        ].map((f) => (
          <div key={f.k} className="min-w-36 shrink-0 rounded-[12px] border border-border bg-surface p-3">
            <dt className="flex items-center gap-1.5 text-xs text-muted"><f.icon className="size-3.5" />{f.k}</dt>
            <dd className="mt-0.5 font-semibold">{f.v}</dd>
            {f.s && <dd className="text-xs text-muted">{f.s}</dd>}
          </div>
        ))}
      </dl>

      <nav aria-label="On this page" className="no-scrollbar sticky top-16 z-20 -mx-4 mt-4 flex gap-1 overflow-x-auto border-b border-border bg-bg/95 px-4 backdrop-blur">
        {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className="inline-flex min-h-11 shrink-0 items-center px-3 text-sm font-medium text-muted hover:text-text">{label}</a>)}
      </nav>

      <div className="grid grid-cols-1 gap-8 pt-6 lg:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 max-w-[720px] flex-col gap-10">
          <section id="overview" className="scroll-mt-32">
            <h2 className="mb-3 text-xl font-semibold">Overview</h2>
            <p className="leading-relaxed">{c.description}</p>
          </section>

          <section id="requirements" className="flex scroll-mt-32 flex-col gap-4">
            <h2 className="text-xl font-semibold">Entry requirements</h2>
            <Card className="p-4">
              <h3 className="mb-2 font-semibold">English language</h3>
              {english.length === 0 ? (
                <div className="flex flex-col gap-2">
                  <p className="text-sm">This course hasn't published its own English requirement.</p>
                  {u.general_english && (
                    <div className="rounded-[8px] bg-surface p-3 text-sm">
                      <p className="font-medium">General guidance from the university</p>
                      <p className="text-muted">IELTS {u.general_english.overall.toFixed(1)} overall, {u.general_english.min_component.toFixed(1)} in each skill. Check with the university for this course.</p>
                      <FactMeta p={u.general_english.provenance} className="mt-2" />
                    </div>
                  )}
                </div>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {english.map((e) => (
                    <li key={e.test} className="flex flex-col gap-1 py-3 first:pt-0">
                      <div className="flex flex-wrap justify-between gap-2"><span className="font-medium">{TEST_LABEL[e.test]}</span><span className="font-semibold tabular-nums">{e.test.startsWith("ielts") ? ieltsText(e.overall, e.components) : pteText(e.overall, e.components)}</span></div>
                      <div className="grid grid-cols-4 gap-1 text-center text-xs">
                        {(Object.entries(e.components) as [string, number][]).map(([k, v]) => <div key={k} className="rounded-md bg-surface py-1"><div className="text-muted">{cap(k)}</div><div className="font-semibold">{e.test.startsWith("ielts") ? v.toFixed(1) : v}</div></div>)}
                      </div>
                      <FactMeta p={e.provenance} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-4">
              <h3 className="mb-2 font-semibold">Academic</h3>
              <ul className="flex flex-col divide-y divide-border">
                {shown(c.requirements.academic).map((a) => (
                  <li key={a.description} className={cn("flex flex-col gap-1 py-3 first:pt-0", store.user && a.source_country === store.user.country.iso2 && "rounded-md bg-primary-soft/50 px-2")}>
                    <span className="text-sm">{a.description}</span>
                    {store.user && a.source_country === store.user.country.iso2 && <span className="text-xs font-medium text-primary">Your country</span>}
                    <FactMeta p={a.provenance} />
                  </li>
                ))}
              </ul>
            </Card>
            {c.requirements.other.length > 0 && (
              <Card className="p-4">
                <h3 className="mb-2 font-semibold">Other requirements</h3>
                <ul className="flex flex-col gap-2 text-sm">
                  {c.requirements.other.map((o) => <li key={o.kind} className="flex items-start gap-2"><Briefcase className="mt-0.5 size-4 text-muted" /><span><b>{cap(o.kind.replace("_", " "))}:</b> {o.description} {o.is_mandatory && <Badge icon={false} className="ml-1">Required</Badge>}</span></li>)}
                </ul>
              </Card>
            )}
          </section>

          <section id="fees" className="flex scroll-mt-32 flex-col gap-4">
            <h2 className="text-xl font-semibold">Fees & costs</h2>
            <Card className="divide-y divide-border">
              {fees.map((f) => (
                <div key={f.type} className="flex flex-col gap-1 p-4">
                  <div className="flex flex-wrap justify-between gap-2"><span className="font-medium">{f.type === "tuition_international" ? "International tuition" : `${cap(f.type)} fee`}</span><span className="font-semibold tabular-nums">{moneyWithPeriod(f.amount_minor, f.period, f.provenance.academic_year)}</span></div>
                  {f.notes && <span className="text-sm text-muted">{f.notes}</span>}
                  <FactMeta p={f.provenance} />
                </div>
              ))}
              {!tuition && <p className="p-4 text-sm text-muted">The university hasn't published a verified international fee for this course yet.</p>}
            </Card>
            <Card className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Estimated first-year cost</h3>
                <Badge tone="unknown" icon={false}>Estimate</Badge>
              </div>
              {u.accommodation.length > 0 && (
                <div className="mb-3 grid gap-2 sm:grid-cols-2">
                  <NativeSelect aria-label="Accommodation" value={accId} onChange={(e) => { setAccId(e.target.value); setRoom(1); }}>{u.accommodation.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</NativeSelect>
                  <NativeSelect aria-label="Room type" value={room} onChange={(e) => setRoom(+e.target.value)}>{acc?.room_types.map((r, i) => <option key={r.room_type} value={i}>{r.room_type} · {money(r.weekly_minor)}/wk</option>)}</NativeSelect>
                </div>
              )}
              <ul className="flex flex-col divide-y divide-border text-sm">
                {cost.lines.map((l) => (
                  <li key={l.key} className={cn("flex justify-between gap-3 py-2", l.informational && "text-muted")}>
                    <span className="flex flex-col">{l.label}{l.note && <span className="text-xs text-muted">{l.note}</span>}</span>
                    <span className="flex shrink-0 flex-col items-end tabular-nums">{money(l.amount_minor)}<span className={cn("text-xs", l.basis === "verified" ? "text-success" : "text-muted")}>{l.basis === "verified" ? "Verified" : "Estimate"}</span></span>
                  </li>
                ))}
                <li className="flex justify-between py-3 text-base font-semibold"><span>Estimated first-year cost</span><span className="tabular-nums">{money(cost.total)}</span></li>
              </ul>
              <DisclaimerNote>Estimate only. Living costs are city guidance, not a quote. Your real costs will depend on your choices. Visa and health-surcharge fees are not included.</DisclaimerNote>
            </Card>
          </section>

          <section id="intakes" className="scroll-mt-32">
            <h2 className="mb-3 text-xl font-semibold">Intakes & deadlines</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {intakes.map((i) => {
                const passed = i.application_deadline !== null && i.application_deadline < "2026-11-04";
                return (
                  <Card key={i.id} className={cn("flex flex-col gap-1 p-4", passed && "opacity-60")}>
                    <span className="font-semibold">{intakeLabel(i.month, i.year)} start</span>
                    <span className="text-sm text-muted">Starts {dateLong(i.start_date)}</span>
                    <span className={cn("text-sm", i.application_deadline && daysUntil(i.application_deadline) < 30 && !passed ? "font-medium text-warning" : "")}>
                      {i.application_deadline ? `Apply by ${dateLong(i.application_deadline)} (${relativeDays(i.application_deadline)})` : "Rolling admissions — apply early"}
                    </span>
                    {i.deposit_deadline && <span className="text-sm text-muted">Deposit by {dateLong(i.deposit_deadline)}</span>}
                    <FactMeta p={i.provenance} className="mt-1" />
                  </Card>
                );
              })}
            </div>
          </section>

          <section id="accommodation" className="scroll-mt-32">
            <h2 className="mb-3 text-xl font-semibold">Accommodation</h2>
            {u.accommodation.length ? (
              <ul className="divide-y divide-border rounded-[12px] border border-border text-sm">
                {u.accommodation.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <span><b>{a.name}</b> <span className="text-muted">· {a.distance_text}</span></span>
                    <span className="tabular-nums">from <b>{money(Math.min(...a.room_types.map((r) => r.weekly_minor)))}</b>/week</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No university accommodation is listed. Most students rent privately.</p>}
            <Link href={`/universities/${u.slug}?tab=accommodation`} className="mt-2 inline-block text-sm font-medium text-primary hover:underline">All room types and prices →</Link>
          </section>

          <section id="scholarships" className="scroll-mt-32">
            <h2 className="mb-3 text-xl font-semibold">Scholarships</h2>
            {scholarships.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {scholarships.map((s) => {
                  const forYou = !s.eligible_nationalities || (store.user && s.eligible_nationalities.includes(store.user.country.iso2));
                  return (
                    <Card key={s.id} className="flex flex-col gap-1 p-4">
                      <span className="font-semibold">{s.name}</span>
                      <span className="font-semibold text-primary">{s.amount_text}</span>
                      <span className="text-sm text-muted">{s.is_automatic ? "Automatic" : `Apply by ${s.deadline ? dateLong(s.deadline) : "—"}`}</span>
                      {s.eligible_nationalities && <span className={cn("text-xs", forYou ? "text-success" : "text-muted")}>{forYou ? "Open to students from your country" : `Only for: ${s.eligible_nationalities.join(", ")}`}</span>}
                      <FactMeta p={s.provenance} className="mt-1" />
                    </Card>
                  );
                })}
              </div>
            ) : <p className="text-sm text-muted">No course-specific scholarships listed.</p>}
          </section>

          <section id="modules" className="scroll-mt-32">
            <h2 className="mb-3 text-xl font-semibold">Modules</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {c.modules.map((m) => <li key={m.name} className="flex items-center justify-between rounded-[8px] border border-border p-3 text-sm"><span>{m.name}</span><span className="text-xs text-muted">{m.credits} credits{m.core ? " · core" : ""}</span></li>)}
            </ul>
          </section>

          <section id="careers" className="scroll-mt-32">
            <h2 className="mb-3 text-xl font-semibold">Careers</h2>
            <p>{c.career_outcomes}</p>
          </section>

          <section id="sources" className="scroll-mt-32">
            <h2 className="mb-3 text-xl font-semibold">Sources & verification</h2>
            <ul className="divide-y divide-border rounded-[12px] border border-border text-sm">
              {allProv.map((x, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <span className="capitalize">{x.label}</span>
                  <span className="flex items-center gap-2"><VerifiedTag status={x.p.status} verifiedAt={x.p.verified_at} compact /><span className="text-muted">{dateLong(x.p.verified_at)}</span><a href={x.p.source_url} target="_blank" rel="noopener nofollow" className="text-primary hover:underline">Source ↗</a></span>
                </li>
              ))}
            </ul>
            <div className="mt-3"><ReportDialog subject={`${title} · ${u.name}`} /></div>
          </section>

          <DisclaimerNote>Entry requirements shown are minimums published by the university. Meeting them does not guarantee an offer. Sample data for prototype only.</DisclaimerNote>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-32 lg:self-start">
          <Card className="p-4">
            <h2 className="mb-1 text-lg font-semibold">Your eligibility</h2>
            {elig ? (
              <>
                <p className={cn("text-sm font-medium", elig.overall === "meets" ? "text-success" : elig.overall === "gap" ? "text-warning" : "text-muted")}>
                  {elig.overall === "meets" ? "You meet the published minimums" : elig.overall === "gap" ? "You have a gap to close" : "Some details are missing"}
                </p>
                <EligibilityChecklist e={elig} />
                <DisclaimerNote>This compares your details with published minimum requirements. It is not an admission decision.</DisclaimerNote>
              </>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-muted">Add your English score, qualification and budget to see what you meet and where the gaps are.</p>
                <Button asChild><Link href={`/auth/sign-in?context=${encodeURIComponent("check your eligibility")}`}>Add your scores</Link></Button>
              </div>
            )}
          </Card>
          {store.user && store.flags["phase2.matching"] && <CourseAIGuidance courseId={c.id} />}
          {store.flags["phase3.interview"] && (
            <Card className="flex flex-col gap-2 p-4">
              <p className="flex items-center gap-2 font-semibold"><Mic className="size-5 text-primary" />Practise your Pre-CAS interview</p>
              <p className="text-sm text-muted">An AI interviewer asks about this course, {u.city} and your funding — just like {u.short_name} might.</p>
              <Button asChild variant="secondary"><Link href={`/interviews/new?course=${c.id}`}>Start practice</Link></Button>
            </Card>
          )}
          {next?.application_deadline && daysUntil(next.application_deadline) < 30 && daysUntil(next.application_deadline) >= 0 && (
            <Banner tone="warning" title={`${intakeLabel(next.month, next.year)} deadline ${relativeDays(next.application_deadline)}`}>Apply by {dateLong(next.application_deadline)}.</Banner>
          )}
        </aside>
      </div>

      {/* Sticky mobile action bar (10 §6.5). */}
      <div className="fixed inset-x-0 bottom-16 z-30 flex gap-2 border-t border-border bg-bg p-3 lg:hidden">
        <ShortlistButton courseId={c.id} label={title} variant="button" className="flex-1" />
        <Button asChild className="flex-1"><a href={c.course_url} target="_blank" rel="noopener nofollow">Official page <ExternalLink /></a></Button>
      </div>
    </div>
  );
}

function CourseAIGuidance({ courseId }: { courseId: string }) {
  const { user } = useStore();
  const { data, loading } = useMockAI(() => courseGuidance(courseId, user!), [courseId]);
  return (
    <AIGuidanceCard title="AI guidance" footer="AI guidance based on verified course data and your profile. It may be wrong — not an admission decision.">
      {loading || !data ? (
        <div className="flex flex-col gap-2" aria-busy><div className="h-3 w-5/6 animate-pulse rounded bg-ai/20" /><div className="h-3 w-4/6 animate-pulse rounded bg-ai/20" /><div className="h-3 w-3/6 animate-pulse rounded bg-ai/20" /></div>
      ) : (
        <div className="flex flex-col gap-2">
          <ul className="list-disc pl-4">{data.points.map((p) => <li key={p.text}>{p.text} <Badge tone={p.basis === "verified" ? "verified" : "unknown"} icon={false} className="ml-1 align-middle">{p.basis === "verified" ? "Verified requirement" : "AI estimate"}</Badge></li>)}</ul>
          {data.next_steps.map((n) => <Link key={n.href} href={n.href} className="font-medium text-ai hover:underline">{n.label} →</Link>)}
        </div>
      )}
    </AIGuidanceCard>
  );
}
