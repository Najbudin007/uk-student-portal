"use client";
import * as React from "react";
import { Accordion, AccordionItem, CheckboxRow, Input, RangeSlider, Segmented, Stepper, Switch, Label, cn } from "@repo/ui";
import type { Facets, SearchState } from "@/lib/search";
import { SKILLS, cap, money } from "@/lib/format";
import { useStore } from "@/lib/store";
import { ACCOM_TYPE_LABEL } from "@/lib/format";
import type { AccommodationType, Skill } from "@/lib/mock/types";

type Set = (fn: (s: SearchState) => SearchState) => void;

function toggle<T>(xs: T[], v: T) { return xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]; }

const TUITION_MIN = 10000, TUITION_MAX = 45000;

function TuitionFilter({ s, set, facets }: { s: SearchState; set: Set; facets: Facets }) {
  const [range, setRange] = React.useState<[number, number]>([s.tuition_min ?? TUITION_MIN, s.tuition_max ?? TUITION_MAX]);
  React.useEffect(() => setRange([s.tuition_min ?? TUITION_MIN, s.tuition_max ?? TUITION_MAX]), [s.tuition_min, s.tuition_max]);
  const commit = (r: [number, number]) => set((x) => ({ ...x, tuition_min: r[0] <= TUITION_MIN ? null : r[0], tuition_max: r[1] >= TUITION_MAX ? null : r[1], page: 1 }));
  const maxCount = Math.max(1, ...facets.tuition.histogram.map((h) => h.count));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-10 items-end gap-0.5" aria-hidden>
        {facets.tuition.histogram.map((h) => {
          const inRange = h.from / 100 >= range[0] - 2500 && h.to / 100 <= range[1] + 2500;
          return <div key={h.from} className={cn("flex-1 rounded-t-sm", inRange ? "bg-primary/60" : "bg-border")} style={{ height: `${(h.count / maxCount) * 100}%`, minHeight: h.count ? 2 : 0 }} />;
        })}
      </div>
      <RangeSlider min={TUITION_MIN} max={TUITION_MAX} step={500} value={range} onValueChange={(v) => setRange([v[0]!, v[1]!])} onValueCommit={(v) => commit([v[0]!, v[1]!])} aria-label="Tuition per year" />
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs text-muted">Min £/year
          <Input inputMode="numeric" value={range[0] <= TUITION_MIN ? "" : range[0]} placeholder="No min"
            onChange={(e) => setRange([Number(e.target.value.replace(/\D/g, "")) || TUITION_MIN, range[1]])} onBlur={() => commit(range)} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">Max £/year
          <Input inputMode="numeric" value={range[1] >= TUITION_MAX ? "" : range[1]} placeholder="No max"
            onChange={(e) => setRange([range[0], Number(e.target.value.replace(/\D/g, "")) || TUITION_MAX])} onBlur={() => commit(range)} />
        </label>
      </div>
      {facets.tuition.unknown > 0 && (s.tuition_max !== null || s.tuition_min !== null) && (
        <p className="text-xs text-muted">{facets.tuition.unknown} course{facets.tuition.unknown > 1 ? "s" : ""} hidden because tuition isn't published.</p>
      )}
    </div>
  );
}

function EnglishFilter({ s, set, facets }: { s: SearchState; set: Set; facets: Facets }) {
  const { user } = useStore();
  const isIelts = s.english_test === "ielts";
  const overall = isIelts ? s.ielts_overall : s.pte_overall;
  const comps = isIelts ? s.ielts : s.pte;
  const myScore = user?.test_scores.find((t) => t.test === (isIelts ? "ielts_academic" : "pte_academic"));
  const setOverall = (v: number | null) => set((x) => ({ ...x, [isIelts ? "ielts_overall" : "pte_overall"]: v, use_profile: false, page: 1 }));
  const setComp = (sk: Skill, v: number | null) => set((x) => {
    const key = isIelts ? "ielts" : "pte";
    const next = { ...x[key] };
    if (v === null) delete next[sk]; else next[sk] = v;
    return { ...x, [key]: next, use_profile: false, page: 1 };
  });
  return (
    <div className="flex flex-col gap-3">
      <Segmented label="English test" value={s.english_test} onChange={(v) => set((x) => ({ ...x, english_test: v }))} options={[{ value: "ielts", label: "IELTS" }, { value: "pte", label: "PTE" }]} className="self-start" />
      {user && myScore && (
        <label className="flex items-center justify-between gap-2 rounded-[8px] bg-surface p-2.5 text-sm">
          <span>Use my scores <span className="text-muted">({isIelts ? myScore.overall.toFixed(1) : myScore.overall})</span></span>
          <Switch checked={s.use_profile} onCheckedChange={(on) => set((x) => on
            ? { ...x, use_profile: true, page: 1, ...(isIelts ? { ielts_overall: myScore.overall, ielts: { ...myScore.components } } : { pte_overall: myScore.overall, pte: { ...myScore.components } }) }
            : { ...x, use_profile: false, ielts_overall: null, ielts: {}, pte_overall: null, pte: {} })} />
        </label>
      )}
      <Stepper label="Overall" value={overall} onChange={setOverall} min={isIelts ? 4 : 10} max={isIelts ? 9 : 90} step={isIelts ? 0.5 : 1} />
      <div className="flex flex-col gap-2 border-l-2 border-border pl-3">
        {SKILLS.map((sk) => <Stepper key={sk} label={cap(sk)} value={comps[sk] ?? null} onChange={(v) => setComp(sk, v)} min={isIelts ? 4 : 10} max={isIelts ? 9 : 90} step={isIelts ? 0.5 : 1} />)}
      </div>
      <p className="text-xs text-muted">Shows courses whose published minimums are at or below your scores, overall and in each skill.</p>
      {(overall !== null || Object.keys(comps).length > 0) && (
        <label className="flex items-start gap-2 text-sm">
          <Switch checked={s.english_unknown === "include"} onCheckedChange={(v) => set((x) => ({ ...x, english_unknown: v ? "include" : "exclude", page: 1 }))} />
          <span>Include courses without a published English requirement {facets.english_unknown > 0 && <span className="text-muted">({facets.english_unknown})</span>}</span>
        </label>
      )}
    </div>
  );
}

export function FilterPanel({ s, set, facets }: { s: SearchState; set: Set; facets: Facets }) {
  const countActive = (keys: (keyof SearchState)[]) => keys.reduce((n, k) => {
    const v = s[k];
    return n + (Array.isArray(v) ? v.length : typeof v === "object" && v !== null ? Object.keys(v).length : v === true || (typeof v === "number" && k !== "page") ? 1 : 0);
  }, 0);
  const badge = (n: number) => (n ? <span className="rounded-full bg-primary px-1.5 text-xs text-primary-fg">{n}</span> : null);

  return (
    <Accordion type="multiple" defaultValue={["subject", "level", "location"]} className="flex flex-col">
      <AccordionItem value="subject" title="Subject" badge={badge(s.subject.length)}>
        <div className="flex flex-col gap-1">
          {facets.subject.map((g) => (
            <div key={g.slug}>
              <CheckboxRow id={`subj-${g.slug}`} label={<b>{g.label}</b>} count={g.count} checked={s.subject.includes(g.slug)} onCheckedChange={() => set((x) => ({ ...x, subject: toggle(x.subject, g.slug), page: 1 }))} />
              <div className="ml-6">
                {g.children.filter((c) => c.count > 0 || s.subject.includes(c.slug)).map((c) => (
                  <CheckboxRow key={c.slug} id={`subj-${c.slug}`} label={c.label} count={c.count} checked={s.subject.includes(c.slug)} onCheckedChange={() => set((x) => ({ ...x, subject: toggle(x.subject, c.slug), page: 1 }))} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </AccordionItem>
      <AccordionItem value="level" title="Degree level" badge={badge(s.degree_level.length)}>
        {facets.degree_level.map((f) => (
          <CheckboxRow key={f.value} id={`lvl-${f.value}`} label={f.label} count={f.count} checked={s.degree_level.includes(f.value)} onCheckedChange={() => set((x) => ({ ...x, degree_level: toggle(x.degree_level, f.value), page: 1 }))} />
        ))}
      </AccordionItem>
      <AccordionItem value="location" title="Location" badge={badge(s.city.length + s.region.length)}>
        <p className="mb-1 text-xs font-medium text-muted">Region</p>
        {facets.region.map((r) => (
          <CheckboxRow key={r.slug} id={`reg-${r.slug}`} label={r.label} count={r.count} disabled={r.count === 0 && !s.region.includes(r.slug)} checked={s.region.includes(r.slug)} onCheckedChange={() => set((x) => ({ ...x, region: toggle(x.region, r.slug), page: 1 }))} />
        ))}
        <p className="mb-1 mt-3 text-xs font-medium text-muted">City</p>
        {facets.city.map((c) => (
          <CheckboxRow key={c.slug} id={`city-${c.slug}`} label={c.label} count={c.count} disabled={c.count === 0 && !s.city.includes(c.slug)} checked={s.city.includes(c.slug)} onCheckedChange={() => set((x) => ({ ...x, city: toggle(x.city, c.slug), page: 1 }))} />
        ))}
      </AccordionItem>
      <AccordionItem value="tuition" title="Tuition per year" badge={badge(s.tuition_max !== null || s.tuition_min !== null ? 1 : 0)}>
        <TuitionFilter s={s} set={set} facets={facets} />
      </AccordionItem>
      <AccordionItem value="intake" title="Intake" badge={badge(s.intake_month.length)}>
        {facets.intake_month.map((m) => (
          <CheckboxRow key={m.value} id={`int-${m.value}`} label={m.label} count={m.count} checked={s.intake_month.includes(m.value)} onCheckedChange={() => set((x) => ({ ...x, intake_month: toggle(x.intake_month, m.value), page: 1 }))} />
        ))}
        <p className="mt-1 text-xs text-muted">Only intakes you can still apply for.</p>
      </AccordionItem>
      <AccordionItem value="english" title="English test" badge={badge(s.ielts_overall !== null || Object.keys(s.ielts).length || s.pte_overall !== null ? 1 : 0)}>
        <EnglishFilter s={s} set={set} facets={facets} />
      </AccordionItem>
      <AccordionItem value="accommodation" title="Accommodation" badge={badge(countActive(["has_accommodation", "accommodation_type", "accommodation_max_weekly"]))}>
        <CheckboxRow id="has-accom" label="University-linked accommodation" count={facets.has_accommodation} checked={s.has_accommodation} onCheckedChange={(v) => set((x) => ({ ...x, has_accommodation: v, page: 1 }))} />
        {(["university_halls", "private_halls", "studio"] as AccommodationType[]).map((t) => (
          <CheckboxRow key={t} id={`acc-${t}`} label={ACCOM_TYPE_LABEL[t]} checked={s.accommodation_type.includes(t)} onCheckedChange={() => set((x) => ({ ...x, accommodation_type: toggle(x.accommodation_type, t), page: 1 }))} />
        ))}
        <div className="mt-2 flex flex-col gap-1">
          <Label htmlFor="acc-max">Rooms from under (£/week)</Label>
          <Input id="acc-max" inputMode="numeric" placeholder="e.g. 180" defaultValue={s.accommodation_max_weekly ?? ""}
            onBlur={(e) => set((x) => ({ ...x, accommodation_max_weekly: Number(e.target.value) || null, page: 1 }))} />
        </div>
      </AccordionItem>
      <AccordionItem value="scholarship" title="Scholarships" badge={badge(s.has_scholarship ? 1 : 0)}>
        <CheckboxRow id="has-sch" label="Has scholarships for international students" count={facets.has_scholarship} checked={s.has_scholarship} onCheckedChange={(v) => set((x) => ({ ...x, has_scholarship: v, page: 1 }))} />
      </AccordionItem>
      <AccordionItem value="mode" title="Study mode" badge={badge(s.study_mode.length)}>
        {facets.study_mode.map((m) => (
          <CheckboxRow key={m.value} id={`mode-${m.value}`} label={m.label} count={m.count} checked={s.study_mode.includes(m.value)} onCheckedChange={() => set((x) => ({ ...x, study_mode: toggle(x.study_mode, m.value), page: 1 }))} />
        ))}
      </AccordionItem>
      <AccordionItem value="more" title="More" badge={badge(countActive(["has_placement", "verified_only", "university_type", "duration_max_months", "ranking_max"]))}>
        <CheckboxRow id="placement" label="Includes a placement year" checked={s.has_placement} onCheckedChange={(v) => set((x) => ({ ...x, has_placement: v, page: 1 }))} />
        <CheckboxRow id="verified" label="Only fully verified facts" checked={s.verified_only} onCheckedChange={(v) => set((x) => ({ ...x, verified_only: v, page: 1 }))} />
        <CheckboxRow id="dur" label="1 year or shorter" checked={s.duration_max_months === 12} onCheckedChange={(v) => set((x) => ({ ...x, duration_max_months: v ? 12 : null, page: 1 }))} />
        <CheckboxRow id="rank" label="Top 30 in league table (sample)" checked={s.ranking_max === 30} onCheckedChange={(v) => set((x) => ({ ...x, ranking_max: v ? 30 : null, page: 1 }))} />
        <p className="mb-1 mt-3 text-xs font-medium text-muted">University type</p>
        {facets.university_type.map((t) => (
          <CheckboxRow key={t.value} id={`ut-${t.value}`} label={t.label} count={t.count} checked={s.university_type.includes(t.value)} onCheckedChange={() => set((x) => ({ ...x, university_type: toggle(x.university_type, t.value), page: 1 }))} />
        ))}
      </AccordionItem>
    </Accordion>
  );
}

export const tuitionLabel = (minor: number) => money(minor);
