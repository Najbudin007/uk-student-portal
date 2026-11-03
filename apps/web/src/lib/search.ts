/**
 * Client-side stand-in for GET /api/v1/search/courses (04 §5). Implements the same filter semantics
 * (component-level English matching, NULL tuition exclusion, disjunctive facets) so the UX can be judged
 * on realistic behaviour. Replaced by the API client once core-api exists.
 */
import { COURSES, SUBJECT_GROUPS, TODAY, UNIVERSITIES, universityBySlug, REGIONS, CITIES, DEGREE_LEVEL_LABEL } from "./mock/data";
import type { Course, CourseSearchItem, DegreeLevel, EligibilityStatus, Skill, StudyMode, University, UniversityType, AccommodationType } from "./mock/types";
import { MONTHS_LONG, money, SKILLS, STUDY_MODE_LABEL, UNI_TYPE_LABEL } from "./format";

export type SortKey = "relevance" | "tuition_asc" | "tuition_desc" | "deadline_asc" | "name_asc" | "ranking_asc";
export const SORT_LABEL: Record<SortKey, string> = {
  relevance: "Best match", tuition_asc: "Lowest tuition", tuition_desc: "Highest tuition",
  deadline_asc: "Deadline soonest", name_asc: "University A–Z", ranking_asc: "Ranking",
};

export interface SearchState {
  q: string;
  city: string[]; region: string[]; subject: string[]; degree_level: DegreeLevel[]; award: string[];
  university_type: UniversityType[]; study_mode: StudyMode[]; intake_month: number[];
  tuition_min: number | null; tuition_max: number | null; // whole pounds in the URL
  has_accommodation: boolean; accommodation_type: AccommodationType[]; accommodation_max_weekly: number | null;
  english_test: "ielts" | "pte";
  ielts_overall: number | null; ielts: Partial<Record<Skill, number>>;
  pte_overall: number | null; pte: Partial<Record<Skill, number>>;
  english_unknown: "include" | "exclude";
  has_scholarship: boolean; has_placement: boolean; verified_only: boolean;
  duration_max_months: number | null; ranking_max: number | null;
  use_profile: boolean;
  sort: SortKey | null; view: "course" | "university"; page: number;
}

export const EMPTY_STATE: SearchState = {
  q: "", city: [], region: [], subject: [], degree_level: [], award: [], university_type: [], study_mode: [], intake_month: [],
  tuition_min: null, tuition_max: null, has_accommodation: false, accommodation_type: [], accommodation_max_weekly: null,
  english_test: "ielts", ielts_overall: null, ielts: {}, pte_overall: null, pte: {}, english_unknown: "exclude",
  has_scholarship: false, has_placement: false, verified_only: false, duration_max_months: null, ranking_max: null,
  use_profile: false, sort: null, view: "course", page: 1,
};

const LIST_KEYS = ["city", "region", "subject", "degree_level", "award", "university_type", "study_mode", "accommodation_type"] as const;
const NUM_KEYS = ["tuition_min", "tuition_max", "accommodation_max_weekly", "ielts_overall", "pte_overall", "duration_max_months", "ranking_max"] as const;
const BOOL_KEYS = ["has_accommodation", "has_scholarship", "has_placement", "verified_only", "use_profile"] as const;

const parseComponents = (v: string | null) => {
  const out: Partial<Record<Skill, number>> = {};
  v?.split(",").forEach((pair) => {
    const [k, n] = pair.split(":");
    if (k && SKILLS.includes(k as Skill) && n && !Number.isNaN(+n)) out[k as Skill] = +n;
  });
  return out;
};
const serialiseComponents = (c: Partial<Record<Skill, number>>) =>
  SKILLS.filter((s) => c[s] !== undefined).map((s) => `${s}:${c[s]!.toFixed(1).replace(/\.0$/, ".0")}`).join(",");

export function parseSearch(sp: URLSearchParams): SearchState {
  const s: SearchState = structuredClone(EMPTY_STATE);
  s.q = (sp.get("q") ?? "").slice(0, 120);
  for (const k of LIST_KEYS) (s[k] as string[]) = sp.getAll(k).flatMap((v) => v.split(",")).filter(Boolean);
  s.intake_month = sp.getAll("intake_month").flatMap((v) => v.split(",")).map(Number).filter((n) => n >= 1 && n <= 12);
  for (const k of NUM_KEYS) { const v = sp.get(k); (s[k] as number | null) = v !== null && v !== "" && !Number.isNaN(+v) ? +v : null; }
  for (const k of BOOL_KEYS) s[k] = sp.get(k) === "true";
  s.ielts = parseComponents(sp.get("ielts"));
  s.pte = parseComponents(sp.get("pte"));
  s.english_test = sp.get("english_test") === "pte" ? "pte" : "ielts";
  s.english_unknown = sp.get("english_unknown") === "include" ? "include" : "exclude";
  const sort = sp.get("sort") as SortKey | null;
  s.sort = sort && sort in SORT_LABEL ? sort : null;
  s.view = sp.get("view") === "university" ? "university" : "course";
  s.page = Math.max(1, Math.min(50, Number(sp.get("page")) || 1));
  return s;
}

export function serialiseSearch(s: SearchState): string {
  const sp = new URLSearchParams();
  if (s.q) sp.set("q", s.q);
  for (const k of LIST_KEYS) if (s[k].length) sp.set(k, [...s[k]].sort().join(","));
  if (s.intake_month.length) sp.set("intake_month", [...s.intake_month].sort((a, b) => a - b).join(","));
  for (const k of NUM_KEYS) if (s[k] !== null) sp.set(k, String(s[k]));
  for (const k of BOOL_KEYS) if (s[k]) sp.set(k, "true");
  if (Object.keys(s.ielts).length) sp.set("ielts", serialiseComponents(s.ielts));
  if (Object.keys(s.pte).length) sp.set("pte", serialiseComponents(s.pte));
  if (s.english_test === "pte") sp.set("english_test", "pte");
  if (s.english_unknown === "include") sp.set("english_unknown", "include");
  if (s.sort) sp.set("sort", s.sort);
  if (s.view === "university") sp.set("view", "university");
  if (s.page > 1) sp.set("page", String(s.page));
  return sp.toString();
}

/* ---------- index ---------- */
const shown = <T extends { provenance: { status: string } }>(rows: T[]) => rows.filter((r) => r.provenance.status !== "unverified");

export function toSearchItem(c: Course, u: University = universityBySlug(c.university_slug)!): CourseSearchItem {
  const tuitionFee = shown(c.fees).find((f) => f.type === "tuition_international");
  const intakes = shown(c.intakes).filter((i) => i.application_deadline === null || i.application_deadline >= TODAY);
  const next = [...intakes].sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  const ielts = shown(c.requirements.english).find((e) => e.test === "ielts_academic");
  const pte = shown(c.requirements.english).find((e) => e.test === "pte_academic");
  const facts = [tuitionFee?.provenance, ielts?.provenance, next?.provenance].filter(Boolean) as { status: string; verified_at: string }[];
  const rooms = u.accommodation.flatMap((a) => a.room_types.map((r) => r.weekly_minor));
  return {
    course: { id: c.id, slug: c.slug, title: c.title, award: c.award, degree_level: c.degree_level, study_mode: c.study_mode, duration_months: c.duration_months, has_placement: c.has_placement },
    university: { slug: u.slug, name: u.name, type: u.type, logo: u.logo, ranking: u.rankings[0] ? { publisher: u.rankings[0].publisher, year: u.rankings[0].year, rank: u.rankings[0].rank } : null },
    location: { city: u.city, city_slug: u.city_slug, region: u.region, region_slug: u.region_slug },
    intake: next ? { id: next.id, month: next.month, year: next.year, application_deadline: next.application_deadline } : null,
    intakes: intakes.map((i) => ({ month: i.month, year: i.year })),
    tuition: tuitionFee ? { amount_minor: tuitionFee.amount_minor, currency: "GBP", period: tuitionFee.period, academic_year: tuitionFee.provenance.academic_year, verified_at: tuitionFee.provenance.verified_at, verification_status: tuitionFee.provenance.status } : null,
    english: {
      ielts: ielts ? { overall: ielts.overall, min_component: Math.min(...Object.values(ielts.components)), components: ielts.components } : null,
      pte: pte ? { overall: pte.overall, min_component: Math.min(...Object.values(pte.components)), components: pte.components } : null,
      general_guidance: !ielts && !!u.general_english,
    },
    accommodation: { available: u.accommodation.length > 0, from_weekly_minor: rooms.length ? Math.min(...rooms) : null, types: [...new Set(u.accommodation.map((a) => a.type))], currency: "GBP" },
    has_scholarship: c.scholarship_ids.length > 0,
    facts_verified: facts.length > 0 && facts.every((f) => f.status === "verified"),
    oldest_verified_at: facts.map((f) => f.verified_at).sort()[0] ?? TODAY,
    published_at: c.published_at,
  };
}

const INDEX: { item: CourseSearchItem; text: string; subjects: string[]; parents: string[] }[] = COURSES
  .filter((c) => c.status === "published")
  .map((c) => {
    const u = universityBySlug(c.university_slug)!;
    return {
      item: toSearchItem(c, u),
      text: `${c.award} ${c.title} ${c.subjects.map((s) => s.name).join(" ")} ${u.name} ${u.city}`.toLowerCase().replace(/\(hons\)/g, ""),
      subjects: c.subjects.map((s) => s.slug), parents: c.subjects.map((s) => s.parent),
    };
  });

export const ALL_ITEMS = INDEX.map((i) => i.item);
export const itemByCourseId = (id: string) => INDEX.find((i) => i.item.course.id === id)?.item;

/* ---------- matching ---------- */
type FacetKey = "city" | "region" | "subject" | "degree_level" | "university_type" | "study_mode" | "intake_month" | "has_accommodation" | "has_scholarship" | "tuition";

function tokens(q: string) { return q.toLowerCase().split(/\s+/).filter((t) => t.length > 1 || /\d/.test(t)); }

function englishStatus(item: CourseSearchItem, s: SearchState): EligibilityStatus | undefined {
  const test = s.english_test;
  const overall = test === "ielts" ? s.ielts_overall : s.pte_overall;
  const comps = test === "ielts" ? s.ielts : s.pte;
  if (overall === null && !Object.keys(comps).length) return undefined;
  const req = test === "ielts" ? item.english.ielts : item.english.pte;
  if (!req) return "unknown";
  if (overall !== null && req.overall > overall) return "gap";
  for (const sk of SKILLS) {
    const mine = comps[sk];
    if (mine !== undefined && req.components[sk] > mine) return "gap";
  }
  return "meets";
}

function matches(row: (typeof INDEX)[number], s: SearchState, skip?: FacetKey) {
  const it = row.item;
  if (s.q) {
    const tk = tokens(s.q);
    if (!tk.every((t) => row.text.includes(t))) return false;
  }
  if (skip !== "city" && s.city.length && !s.city.includes(it.location.city_slug)) return false;
  if (skip !== "region" && s.region.length && !s.region.includes(it.location.region_slug)) return false;
  if (skip !== "subject" && s.subject.length && !s.subject.some((x) => row.subjects.includes(x) || row.parents.includes(x))) return false;
  if (skip !== "degree_level" && s.degree_level.length && !s.degree_level.includes(it.course.degree_level)) return false;
  if (s.award.length && !s.award.some((a) => it.course.award.toLowerCase().startsWith(a.toLowerCase()))) return false;
  if (skip !== "university_type" && s.university_type.length && !s.university_type.includes(it.university.type)) return false;
  if (skip !== "study_mode" && s.study_mode.length && !s.study_mode.includes(it.course.study_mode)) return false;
  if (skip !== "intake_month" && s.intake_month.length && !it.intakes.some((i) => s.intake_month.includes(i.month))) return false;
  if (skip !== "tuition" && (s.tuition_min !== null || s.tuition_max !== null)) {
    if (!it.tuition) return false; // NULL tuition excluded when a bound is set (04 §5.3)
    if (s.tuition_min !== null && it.tuition.amount_minor < s.tuition_min * 100) return false;
    if (s.tuition_max !== null && it.tuition.amount_minor > s.tuition_max * 100) return false;
  }
  if (skip !== "has_accommodation" && s.has_accommodation && !it.accommodation.available) return false;
  if (s.accommodation_type.length && !it.accommodation.types.some((t) => s.accommodation_type.includes(t))) return false;
  if (s.accommodation_max_weekly !== null && (it.accommodation.from_weekly_minor === null || it.accommodation.from_weekly_minor > s.accommodation_max_weekly * 100)) return false;
  const es = englishStatus(it, s);
  if (es === "gap") return false;
  if (es === "unknown" && s.english_unknown === "exclude") return false;
  if (skip !== "has_scholarship" && s.has_scholarship && !it.has_scholarship) return false;
  if (s.has_placement && !it.course.has_placement) return false;
  if (s.verified_only && !it.facts_verified) return false;
  if (s.duration_max_months !== null && it.course.duration_months > s.duration_max_months) return false;
  if (s.ranking_max !== null && (!it.university.ranking || it.university.ranking.rank > s.ranking_max)) return false;
  return true;
}

function relevance(row: (typeof INDEX)[number], q: string) {
  const title = `${row.item.course.award} ${row.item.course.title}`.toLowerCase();
  return tokens(q).reduce((acc, t) => acc + (title.includes(t) ? 3 : 0) + (row.text.includes(t) ? 1 : 0), 0) - title.length / 200;
}

function sortRows(rows: (typeof INDEX)[number][], s: SearchState) {
  const sort = s.sort ?? (s.q ? "relevance" : "tuition_asc");
  const tu = (r: (typeof INDEX)[number]) => r.item.tuition?.amount_minor ?? Number.POSITIVE_INFINITY;
  const cmp: Record<SortKey, (a: (typeof INDEX)[number], b: (typeof INDEX)[number]) => number> = {
    relevance: (a, b) => relevance(b, s.q) - relevance(a, s.q),
    tuition_asc: (a, b) => tu(a) - tu(b),
    tuition_desc: (a, b) => (b.item.tuition?.amount_minor ?? -1) - (a.item.tuition?.amount_minor ?? -1),
    deadline_asc: (a, b) => (a.item.intake?.application_deadline ?? "9999").localeCompare(b.item.intake?.application_deadline ?? "9999"),
    name_asc: (a, b) => a.item.university.name.localeCompare(b.item.university.name) || a.item.course.title.localeCompare(b.item.course.title),
    ranking_asc: (a, b) => (a.item.university.ranking?.rank ?? 999) - (b.item.university.ranking?.rank ?? 999),
  };
  return [...rows].sort((a, b) => cmp[sort](a, b) || tu(a) - tu(b));
}

/* ---------- facets ---------- */
function countBy<T extends string | number>(rows: (typeof INDEX)[number][], f: (r: (typeof INDEX)[number]) => T[]) {
  const m = new Map<T, number>();
  for (const r of rows) for (const v of new Set(f(r))) m.set(v, (m.get(v) ?? 0) + 1);
  return m;
}

export interface Facets {
  city: { slug: string; label: string; count: number }[];
  region: { slug: string; label: string; count: number }[];
  subject: { slug: string; label: string; count: number; children: { slug: string; label: string; count: number }[] }[];
  degree_level: { value: DegreeLevel; label: string; count: number }[];
  university_type: { value: UniversityType; label: string; count: number }[];
  study_mode: { value: StudyMode; label: string; count: number }[];
  intake_month: { value: number; label: string; count: number }[];
  tuition: { min: number; max: number; histogram: { from: number; to: number; count: number }[]; unknown: number };
  has_accommodation: number; has_scholarship: number; english_unknown: number;
}

function facetRows(s: SearchState, key: FacetKey) { return INDEX.filter((r) => matches(r, s, key)); }

function computeFacets(s: SearchState): Facets {
  const cityC = countBy(facetRows(s, "city"), (r) => [r.item.location.city_slug]);
  const regionC = countBy(facetRows(s, "region"), (r) => [r.item.location.region_slug]);
  const subjRows = facetRows(s, "subject");
  const subjC = countBy(subjRows, (r) => r.subjects);
  const parentC = countBy(subjRows, (r) => r.parents);
  const levelC = countBy(facetRows(s, "degree_level"), (r) => [r.item.course.degree_level]);
  const typeC = countBy(facetRows(s, "university_type"), (r) => [r.item.university.type]);
  const modeC = countBy(facetRows(s, "study_mode"), (r) => [r.item.course.study_mode]);
  const intakeC = countBy(facetRows(s, "intake_month"), (r) => r.item.intakes.map((i) => i.month));
  const tuitionRows = facetRows(s, "tuition");
  const amounts = tuitionRows.map((r) => r.item.tuition?.amount_minor).filter((x): x is number => x !== undefined);
  const lo = 1_000_000, hi = 4_500_000, step = 250_000;
  const histogram = [];
  for (let from = lo; from < hi; from += step) histogram.push({ from, to: from + step, count: amounts.filter((a) => a >= from && a < from + step).length });
  return {
    city: CITIES.map((c) => ({ slug: c.slug, label: c.label, count: cityC.get(c.slug) ?? 0 })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    region: REGIONS.map((r) => ({ slug: r.slug, label: r.label, count: regionC.get(r.slug) ?? 0 })),
    subject: SUBJECT_GROUPS.map((g) => ({ slug: g.slug, label: g.name, count: parentC.get(g.slug) ?? 0, children: g.children.map((c) => ({ slug: c.slug, label: c.name, count: subjC.get(c.slug) ?? 0 })) })),
    degree_level: (["foundation", "pre_masters", "undergraduate", "postgraduate_taught", "postgraduate_research"] as DegreeLevel[]).map((v) => ({ value: v, label: DEGREE_LEVEL_LABEL[v], count: levelC.get(v) ?? 0 })).filter((x) => x.count > 0 || s.degree_level.includes(x.value)),
    university_type: (["public", "private", "college"] as UniversityType[]).map((v) => ({ value: v, label: UNI_TYPE_LABEL[v], count: typeC.get(v) ?? 0 })),
    study_mode: (["full_time", "part_time"] as StudyMode[]).map((v) => ({ value: v, label: STUDY_MODE_LABEL[v], count: modeC.get(v) ?? 0 })),
    intake_month: [1, 5, 9].map((m) => ({ value: m, label: MONTHS_LONG[m - 1]!, count: intakeC.get(m) ?? 0 })),
    tuition: { min: amounts.length ? Math.min(...amounts) : lo, max: amounts.length ? Math.max(...amounts) : hi, histogram, unknown: tuitionRows.filter((r) => !r.item.tuition).length },
    has_accommodation: facetRows(s, "has_accommodation").filter((r) => r.item.accommodation.available).length,
    has_scholarship: facetRows(s, "has_scholarship").filter((r) => r.item.has_scholarship).length,
    english_unknown: INDEX.filter((r) => matches(r, { ...s, english_unknown: "include" }) && englishStatus(r.item, s) === "unknown").length,
  };
}

/* ---------- active filter chips + empty-state suggestion ---------- */
export interface ActiveFilter { key: string; label: string; remove: (s: SearchState) => SearchState }

export function activeFilters(s: SearchState): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  const listChip = <K extends "city" | "region" | "subject" | "degree_level" | "university_type" | "study_mode" | "accommodation_type" | "award">(k: K, label: (v: string) => string) =>
    (s[k] as string[]).forEach((v) => out.push({ key: `${k}:${v}`, label: label(v), remove: (x) => ({ ...x, [k]: (x[k] as string[]).filter((y) => y !== v) }) }));
  if (s.q) out.push({ key: "q", label: `“${s.q}”`, remove: (x) => ({ ...x, q: "" }) });
  listChip("subject", (v) => SUBJECT_GROUPS.flatMap((g) => [{ slug: g.slug, name: g.name }, ...g.children]).find((x) => x.slug === v)?.name ?? v);
  listChip("degree_level", (v) => DEGREE_LEVEL_LABEL[v as DegreeLevel]);
  listChip("award", (v) => v);
  listChip("region", (v) => REGIONS.find((r) => r.slug === v)?.label ?? v);
  listChip("city", (v) => CITIES.find((c) => c.slug === v)?.label ?? v);
  if (s.tuition_min !== null || s.tuition_max !== null)
    out.push({ key: "tuition", label: s.tuition_min !== null && s.tuition_max !== null ? `${money(s.tuition_min * 100)}–${money(s.tuition_max * 100)} / year` : s.tuition_max !== null ? `Under ${money(s.tuition_max * 100)} / year` : `Over ${money(s.tuition_min! * 100)} / year`, remove: (x) => ({ ...x, tuition_min: null, tuition_max: null }) });
  s.intake_month.forEach((m) => out.push({ key: `intake:${m}`, label: `${MONTHS_LONG[m - 1]} intake`, remove: (x) => ({ ...x, intake_month: x.intake_month.filter((y) => y !== m) }) }));
  if (s.ielts_overall !== null || Object.keys(s.ielts).length) {
    const comps = Object.values(s.ielts);
    out.push({ key: "ielts", label: `IELTS ${s.ielts_overall?.toFixed(1) ?? "–"}${comps.length ? ` (${Math.min(...comps).toFixed(1)}+ each)` : ""}`, remove: (x) => ({ ...x, ielts_overall: null, ielts: {}, use_profile: false }) });
  }
  if (s.pte_overall !== null || Object.keys(s.pte).length) out.push({ key: "pte", label: `PTE ${s.pte_overall ?? "–"}`, remove: (x) => ({ ...x, pte_overall: null, pte: {}, use_profile: false }) });
  if (s.has_accommodation) out.push({ key: "accom", label: "Accommodation", remove: (x) => ({ ...x, has_accommodation: false }) });
  listChip("accommodation_type", (v) => v.replace(/_/g, " "));
  if (s.accommodation_max_weekly !== null) out.push({ key: "accom_max", label: `Rooms under ${money(s.accommodation_max_weekly * 100)}/wk`, remove: (x) => ({ ...x, accommodation_max_weekly: null }) });
  if (s.has_scholarship) out.push({ key: "sch", label: "Scholarships", remove: (x) => ({ ...x, has_scholarship: false }) });
  listChip("study_mode", (v) => STUDY_MODE_LABEL[v as StudyMode]);
  listChip("university_type", (v) => UNI_TYPE_LABEL[v as UniversityType]);
  if (s.has_placement) out.push({ key: "placement", label: "Placement year", remove: (x) => ({ ...x, has_placement: false }) });
  if (s.verified_only) out.push({ key: "verified", label: "Verified only", remove: (x) => ({ ...x, verified_only: false }) });
  if (s.duration_max_months !== null) out.push({ key: "dur", label: `≤ ${s.duration_max_months} months`, remove: (x) => ({ ...x, duration_max_months: null }) });
  if (s.ranking_max !== null) out.push({ key: "rank", label: `Top ${s.ranking_max}`, remove: (x) => ({ ...x, ranking_max: null }) });
  return out;
}

/* ---------- main entry ---------- */
export interface SearchResult {
  items: CourseSearchItem[]; total: number; page: number; per_page: number; facets: Facets;
  suggestion: { filter: ActiveFilter; count: number } | null;
  universities: { university: University; count: number; tuition_from: number | null; items: CourseSearchItem[] }[];
  took_ms: number;
}

export const PER_PAGE = 20;

export function searchCourses(s: SearchState): SearchResult {
  const t0 = performance.now();
  const rows = sortRows(INDEX.filter((r) => matches(r, s)), s);
  const items = rows.map((r) => ({ ...r.item, english: { ...r.item.english, student_status: englishStatus(r.item, s) } }));
  let suggestion: SearchResult["suggestion"] = null;
  if (!items.length) {
    for (const f of activeFilters(s)) {
      const n = INDEX.filter((r) => matches(r, f.remove(s))).length;
      if (n > 0 && (!suggestion || n > suggestion.count)) suggestion = { filter: f, count: n };
    }
  }
  const byUni = new Map<string, CourseSearchItem[]>();
  for (const it of items) byUni.set(it.university.slug, [...(byUni.get(it.university.slug) ?? []), it]);
  return {
    items: items.slice((s.page - 1) * PER_PAGE, s.page * PER_PAGE),
    total: items.length, page: s.page, per_page: PER_PAGE, facets: computeFacets(s), suggestion,
    universities: [...byUni.entries()].map(([slug, its]) => ({
      university: universityBySlug(slug)!, count: its.length, items: its,
      tuition_from: its.reduce<number | null>((m, i) => (i.tuition && (m === null || i.tuition.amount_minor < m) ? i.tuition.amount_minor : m), null),
    })),
    took_ms: Math.round(performance.now() - t0),
  };
}

/* ---------- autocomplete (GET /search/suggest) ---------- */
export type Suggestion = { type: "course" | "university" | "city" | "subject"; label: string; sub?: string; href: string };

export function suggest(q: string): Suggestion[] {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  const out: Suggestion[] = [];
  for (const g of SUBJECT_GROUPS) for (const c of [{ slug: g.slug, name: g.name }, ...g.children])
    if (c.name.toLowerCase().includes(t)) out.push({ type: "subject", label: c.name, sub: "Subject", href: `/courses?subject=${c.slug}` });
  for (const c of CITIES) if (c.label.toLowerCase().includes(t)) out.push({ type: "city", label: c.label, sub: "City", href: `/courses?city=${c.slug}` });
  for (const u of UNIVERSITIES) if (u.name.toLowerCase().includes(t)) out.push({ type: "university", label: u.name, sub: u.city, href: `/universities/${u.slug}` });
  const titles = new Map<string, number>();
  for (const r of INDEX) { const ttl = `${r.item.course.award.replace(" (Hons)", "")} ${r.item.course.title}`; if (ttl.toLowerCase().includes(t)) titles.set(ttl, (titles.get(ttl) ?? 0) + 1); }
  for (const [ttl, n] of [...titles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)) out.push({ type: "course", label: ttl, sub: `${n} course${n > 1 ? "s" : ""}`, href: `/courses?q=${encodeURIComponent(ttl)}` });
  return out.slice(0, 8);
}

export function universityList(opts: { q?: string; city?: string[]; region?: string[]; type?: UniversityType[]; has_accommodation?: boolean; sort?: "name_asc" | "ranking_asc" }) {
  return UNIVERSITIES.filter((u) => u.status === "published")
    .filter((u) => !opts.q || u.name.toLowerCase().includes(opts.q.toLowerCase()) || u.city.toLowerCase().includes(opts.q.toLowerCase()))
    .filter((u) => !opts.city?.length || opts.city.includes(u.city_slug))
    .filter((u) => !opts.region?.length || opts.region.includes(u.region_slug))
    .filter((u) => !opts.type?.length || opts.type.includes(u.type))
    .filter((u) => !opts.has_accommodation || u.accommodation.length > 0)
    .map((u) => {
      const its = ALL_ITEMS.filter((i) => i.university.slug === u.slug);
      const fees = its.map((i) => i.tuition?.amount_minor).filter((x): x is number => x !== undefined);
      return { university: u, course_count: its.length, tuition_range: fees.length ? [Math.min(...fees), Math.max(...fees)] as const : null,
        intake_months: [...new Set(its.flatMap((i) => i.intakes.map((x) => x.month)))].sort((a, b) => a - b) };
    })
    .sort((a, b) => opts.sort === "ranking_asc" ? (a.university.rankings[0]?.rank ?? 999) - (b.university.rankings[0]?.rank ?? 999) : a.university.name.localeCompare(b.university.name));
}
