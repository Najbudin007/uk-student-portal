"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { X, Columns3 } from "lucide-react";
import { Button, EmptyState, Switch, cn, DisclaimerNote } from "@repo/ui";
import { PageTitle, ShortlistButton, UniLogo, courseHref, EnglishStatusLine } from "@/components/domain";
import { courseById, universityBySlug } from "@/lib/mock/data";
import { itemByCourseId } from "@/lib/search";
import { eligibility } from "@/lib/eligibility";
import { dateLong, durationText, ieltsText, intakeLabel, money, pteText, STUDY_MODE_LABEL } from "@/lib/format";
import { useStore } from "@/lib/store";

type Row = { group: string; label: string; values: (string | React.ReactNode)[]; raw: (number | string | null)[]; best?: "min" };

export function Compare() {
  const sp = useSearchParams();
  const router = useRouter();
  const store = useStore();
  const fromUrl = sp.get("c")?.split(",").filter(Boolean) ?? [];
  const ids = (fromUrl.length ? fromUrl : store.compare).filter((id) => courseById(id)).slice(0, 4);
  const [diffOnly, setDiffOnly] = React.useState(false);

  React.useEffect(() => { if (!fromUrl.length && store.hydrated && store.compare.length) router.replace(`/compare?c=${store.compare.join(",")}`); }, [store.hydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!store.hydrated) return <div className="container-page py-16" />;
  if (!ids.length) return (
    <div className="container-page py-10"><EmptyState icon={Columns3} title="Nothing to compare yet" body="Tick “Compare” on up to 4 courses in search results or your shortlist." action={<Button asChild><Link href="/courses">Find courses</Link></Button>} /></div>
  );

  const cols = ids.map((id) => {
    const c = courseById(id)!; const u = universityBySlug(c.university_slug)!; const it = itemByCourseId(id)!;
    const ielts = c.requirements.english.find((e) => e.test === "ielts_academic" && e.provenance.status !== "unverified");
    const pte = c.requirements.english.find((e) => e.test === "pte_academic" && e.provenance.status !== "unverified");
    const deposit = c.fees.find((f) => f.type === "deposit");
    const rooms = u.accommodation.flatMap((a) => a.room_types.map((r) => r.weekly_minor));
    const ac = store.user ? c.requirements.academic.find((a) => a.source_country === store.user!.country.iso2) : undefined;
    return { c, u, it, ielts, pte, deposit, rooms, ac, elig: store.user ? eligibility(c, u, store.user) : null };
  });

  const rows: Row[] = [
    { group: "Basics", label: "City", values: cols.map((x) => x.u.city), raw: cols.map((x) => x.u.city) },
    { group: "Basics", label: "Duration", values: cols.map((x) => durationText(x.c.duration_months)), raw: cols.map((x) => x.c.duration_months) },
    { group: "Basics", label: "Study mode", values: cols.map((x) => STUDY_MODE_LABEL[x.c.study_mode]), raw: cols.map((x) => x.c.study_mode) },
    { group: "Basics", label: "Placement year", values: cols.map((x) => (x.c.has_placement ? "Yes" : "No")), raw: cols.map((x) => String(x.c.has_placement)) },
    { group: "Basics", label: "Ranking (sample)", values: cols.map((x) => (x.u.rankings[0] ? `#${x.u.rankings[0].rank}` : "—")), raw: cols.map((x) => x.u.rankings[0]?.rank ?? null), best: "min" },
    { group: "Costs", label: "Tuition / year", values: cols.map((x) => (x.it.tuition ? <>{money(x.it.tuition.amount_minor)}<span className="block text-xs text-muted">{x.it.tuition.academic_year}</span></> : "Not published")), raw: cols.map((x) => x.it.tuition?.amount_minor ?? null), best: "min" },
    { group: "Costs", label: "Deposit", values: cols.map((x) => (x.deposit ? money(x.deposit.amount_minor) : "—")), raw: cols.map((x) => x.deposit?.amount_minor ?? null), best: "min" },
    { group: "Costs", label: "Scholarships", values: cols.map((x) => String(x.c.scholarship_ids.length)), raw: cols.map((x) => x.c.scholarship_ids.length) },
    { group: "Requirements", label: "IELTS", values: cols.map((x) => (x.ielts ? ieltsText(x.ielts.overall, x.ielts.components) : x.it.english.general_guidance ? "General guidance only" : "—")), raw: cols.map((x) => x.ielts?.overall ?? null), best: "min" },
    { group: "Requirements", label: "PTE", values: cols.map((x) => (x.pte ? pteText(x.pte.overall, x.pte.components) : "—")), raw: cols.map((x) => x.pte?.overall ?? null), best: "min" },
    ...(store.user ? [{ group: "Requirements", label: `Academic (${store.user.country.name})`, values: cols.map((x) => x.ac?.description.replace(/^[A-Za-z]+: /, "") ?? "No country-specific requirement"), raw: cols.map((x) => x.ac?.description ?? null) }] : []),
    { group: "Intakes", label: "Intakes", values: cols.map((x) => x.it.intakes.map((i) => intakeLabel(i.month, i.year, true)).join(", ") || "—"), raw: cols.map((x) => x.it.intakes.map((i) => `${i.year}${i.month}`).join()) },
    { group: "Intakes", label: "Next deadline", values: cols.map((x) => (x.it.intake?.application_deadline ? dateLong(x.it.intake.application_deadline) : "—")), raw: cols.map((x) => x.it.intake?.application_deadline ?? null), best: "min" },
    { group: "Accommodation", label: "Rooms from", values: cols.map((x) => (x.rooms.length ? `${money(Math.min(...x.rooms))}/wk` : "None listed")), raw: cols.map((x) => (x.rooms.length ? Math.min(...x.rooms) : null)), best: "min" },
    { group: "Accommodation", label: "Rooms up to", values: cols.map((x) => (x.rooms.length ? `${money(Math.max(...x.rooms))}/wk` : "—")), raw: cols.map((x) => (x.rooms.length ? Math.max(...x.rooms) : null)) },
    { group: "Verification", label: "Oldest fact checked", values: cols.map((x) => dateLong(x.it.oldest_verified_at)), raw: cols.map((x) => x.it.oldest_verified_at) },
    ...(store.user ? [{ group: "Your eligibility", label: "English", values: cols.map((x) => <EnglishStatusLine key={x.c.id} status={x.elig!.items.find((i) => i.kind === "english")?.status} />), raw: cols.map((x) => x.elig!.items.find((i) => i.kind === "english")?.status ?? null) },
      { group: "Your eligibility", label: "Budget", values: cols.map((x) => { const b = x.elig!.items.find((i) => i.kind === "tuition_budget")!; return <span key={x.c.id} className={b.status === "meets" ? "text-success" : b.status === "gap" ? "text-warning" : "text-muted"}>{b.status === "meets" ? "Within budget" : b.gaps[0] ?? "Unknown"}</span>; }), raw: [] }] : []),
  ];
  const visible = rows.filter((r) => !diffOnly || r.raw.length === 0 || new Set(r.raw.map(String)).size > 1);
  const groups = [...new Set(visible.map((r) => r.group))];
  const remove = (id: string) => { const next = ids.filter((x) => x !== id); if (store.compare.includes(id)) store.toggleCompare(id); router.replace(next.length ? `/compare?c=${next.join(",")}` : "/compare"); };

  return (
    <div className="container-page">
      <PageTitle title="Compare courses" sub={`${ids.length} of 4`} action={<label className="flex items-center gap-2 text-sm">Highlight differences<Switch checked={diffOnly} onCheckedChange={setDiffOnly} /></label>} />
      <div className="no-scrollbar -mx-4 overflow-x-auto px-4 pb-6 [scroll-snap-type:x_mandatory]">
        <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-32 bg-bg sm:w-44" />
              {cols.map((x) => (
                <th key={x.c.id} scope="col" className="sticky top-16 min-w-44 border-b border-border bg-bg p-3 text-left align-top font-normal [scroll-snap-align:start]">
                  <div className="flex items-start justify-between gap-1">
                    <UniLogo logo={x.u.logo} name={x.u.name} size={32} />
                    <div className="flex">
                      <ShortlistButton courseId={x.c.id} label={x.c.title} />
                      <button onClick={() => remove(x.c.id)} className="grid size-11 place-items-center rounded-full hover:bg-surface" aria-label={`Remove ${x.c.title} from compare`}><X className="size-4" /></button>
                    </div>
                  </div>
                  <Link href={courseHref(x.it)} className="mt-1 block font-semibold hover:underline">{x.c.award} {x.c.title}</Link>
                  <span className="text-xs text-muted">{x.u.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g}>
              <tr><th colSpan={cols.length + 1} className="sticky left-0 bg-bg pb-1 pt-5 text-left text-xs font-semibold uppercase tracking-wide text-muted">{g}</th></tr>
              {visible.filter((r) => r.group === g).map((r) => {
                const nums = r.raw.filter((v): v is number | string => v !== null);
                const best = r.best === "min" && new Set(nums.map(String)).size > 1 ? [...nums].sort((a, b) => (a < b ? -1 : 1))[0] : undefined;
                return (
                  <tr key={r.label}>
                    <th scope="row" className="sticky left-0 z-10 border-b border-border bg-bg py-3 pr-3 text-left font-medium text-muted">{r.label}</th>
                    {r.values.map((v, i) => <td key={i} className={cn("border-b border-border p-3 align-top", best !== undefined && r.raw[i] === best && "bg-primary-soft/60")}>{v}</td>)}
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      <DisclaimerNote className="pb-6">Shaded cells show the lowest value in that row. This is not a recommendation. Requirements are published minimums and don't guarantee an offer.</DisclaimerNote>
    </div>
  );
}
