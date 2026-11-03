/**
 * Mock consultancy catalogue + recommendation agent (06 §4). Seed mix mirrors 09 §6.2:
 * 15 approved, 3 pending, 3 suspended, 2 deactivated, 2 rejected. The approval gate is applied in the
 * "query" (eligibleConsultancies), never in the prompt; sponsored placements come from a separate query.
 */
import type { StudentUser } from "../mock/types";
import { jitter, outcomeGuardrail, sleep, validateEntities, writeLog } from "./client";

export type ConsultancyStatus = "pending" | "approved" | "suspended" | "deactivated" | "rejected";
export interface Counsellor { id: string; name: string; title: string; languages: string[]; years: number; specialisms: string[]; rating: number; reviews: number; price_minor: number; currency: "GBP"; online: boolean; in_person_city: string | null; next_available: string; bio: string; hue: number; consultancy_slug: string | null }
export interface Consultancy {
  id: string; slug: string; name: string; status: ConsultancyStatus; is_active: boolean; deleted_at: string | null;
  city: string; country_iso2: string; online: boolean; destinations: string[]; operating_countries: string[];
  services: string[]; subjects: string[]; degree_levels: string[]; rating: number; reviews: number; founded: number;
  about: string; offices: { city: string; address: string }[]; languages: string[]; priority: number; weight: number;
  hue: number; approved_at: string | null;
}

const SERVICES = ["University shortlisting", "Application support", "Personal statement review", "Pre-CAS interview prep", "Visa application guidance", "Scholarship applications", "Accommodation help", "Pre-departure briefing"];

type Seed = [name: string, city: string, iso: string, status: ConsultancyStatus, active: boolean, online: boolean, subjects: string[], rating: number, reviews: number, priority: number];
const SEEDS: Seed[] = [
  ["Himalayan Pathways Education", "Kathmandu", "NP", "approved", true, true, ["computing", "business"], 4.7, 312, 80],
  ["Lalitpur Study Link", "Lalitpur", "NP", "approved", true, true, ["computing", "engineering"], 4.5, 188, 60],
  ["Everest Scholars Consultancy", "Kathmandu", "NP", "approved", true, false, ["business", "health"], 4.4, 241, 70],
  ["Pokhara Student Hub", "Pokhara", "NP", "approved", true, true, ["health", "business"], 4.6, 97, 50],
  ["Ganga Global Education", "Delhi", "IN", "approved", true, true, ["computing", "business", "engineering"], 4.3, 520, 75],
  ["Mumbai Meridian Admissions", "Mumbai", "IN", "approved", true, true, ["business", "law"], 4.5, 403, 65],
  ["Hyderabad UK Desk", "Hyderabad", "IN", "approved", true, true, ["computing", "engineering"], 4.2, 276, 55],
  ["Lagos Gateway Admissions", "Lagos", "NG", "approved", true, true, ["business", "health", "law"], 4.6, 214, 70],
  ["Abuja Bright Futures", "Abuja", "NG", "approved", true, false, ["engineering", "computing"], 4.1, 132, 45],
  ["Dhaka Horizons Education", "Dhaka", "BD", "approved", true, true, ["computing", "business"], 4.4, 178, 60],
  ["Chattogram UniConnect", "Chattogram", "BD", "approved", true, false, ["engineering", "health"], 4.0, 64, 40],
  ["Colombo Lion Education", "Colombo", "LK", "approved", true, true, ["business", "computing"], 4.5, 120, 50],
  ["Northern Lights Student Advisory", "Manchester", "GB", "approved", true, true, ["computing", "business", "health"], 4.8, 156, 85],
  ["Thames Admit Partners", "London", "GB", "approved", true, true, ["business", "law"], 4.6, 289, 75],
  ["Bridgewater Global Pathways", "Birmingham", "GB", "approved", true, true, ["engineering", "computing"], 4.3, 98, 55],
  ["Kathmandu Quick Visa Services", "Kathmandu", "NP", "pending", true, true, ["business"], 0, 0, 50],
  ["Sunrise Overseas Education", "Delhi", "IN", "pending", true, true, ["computing"], 0, 0, 50],
  ["Port Harcourt Study Abroad", "Port Harcourt", "NG", "pending", true, false, ["engineering"], 0, 0, 50],
  ["Global Dream Consultants", "Kathmandu", "NP", "suspended", true, true, ["computing", "business"], 3.1, 88, 90],
  ["Visa Express Bangladesh", "Dhaka", "BD", "suspended", false, true, ["business"], 2.8, 45, 90],
  ["FastTrack UK Admissions", "Lagos", "NG", "suspended", true, true, ["business"], 3.4, 61, 95],
  ["Old Town Education Centre", "Pune", "IN", "deactivated", false, false, ["engineering"], 4.0, 30, 40],
  ["Bagmati Abroad Studies", "Bhaktapur", "NP", "deactivated", false, true, ["health"], 3.9, 22, 40],
  ["100% Visa Consultancy", "Kathmandu", "NP", "rejected", false, true, ["business"], 0, 0, 99],
  ["Guaranteed Admits Ltd", "Abuja", "NG", "rejected", false, true, ["computing"], 0, 0, 99],
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const CONSULTANCIES: Consultancy[] = SEEDS.map(([name, city, iso, status, active, online, subjects, rating, reviews, priority], i) => ({
  id: `01JCONS${String(i).padStart(19, "0")}`, slug: slug(name), name, status, is_active: active, deleted_at: null,
  city, country_iso2: iso, online, destinations: ["GB"], operating_countries: iso === "GB" ? ["NP", "IN", "NG", "BD", "LK", "PK"] : [iso],
  services: SERVICES.filter((_, k) => (k + i) % 3 !== 0), subjects, degree_levels: ["postgraduate_taught", "undergraduate", ...(i % 2 ? ["foundation"] : [])],
  rating, reviews, founded: 2005 + (i % 15), priority, weight: 1,
  about: `${name} helps students from ${city} and beyond apply to UK universities. Our counsellors have placed students at universities across England, Scotland and Wales, with a focus on ${subjects.join(" and ")} courses.`,
  offices: [{ city, address: `${(i * 7) % 90 + 1} ${["Durbar Marg", "Ring Road", "Victoria Island", "Gulshan Avenue", "MG Road", "Oxford Road"][i % 6]}` }],
  languages: iso === "NP" ? ["English", "Nepali", "Hindi"] : iso === "IN" ? ["English", "Hindi"] : iso === "BD" ? ["English", "Bengali"] : iso === "NG" ? ["English", "Yoruba"] : ["English"],
  hue: (i * 47) % 360, approved_at: status === "approved" ? "2026-06-01T00:00:00Z" : null,
}));

export const SPONSORED_PLACEMENTS = [
  { consultancy_slug: "ganga-global-education", placement: "consultancies_top", starts: "2026-10-01", ends: "2026-12-31", active: true },
  { consultancy_slug: "global-dream-consultants", placement: "consultancies_top", starts: "2026-10-01", ends: "2026-12-31", active: true }, // suspended → gate must drop it
  { consultancy_slug: "thames-admit-partners", placement: "consultancies_top", starts: "2026-11-01", ends: "2027-01-31", active: true },
  { consultancy_slug: "lagos-gateway-admissions", placement: "consultancies_top", starts: "2026-05-01", ends: "2026-08-31", active: false },
];

/** The SQL gate (rule 2): status = 'approved' AND is_active AND deleted_at IS NULL + eligibility filters. */
export function eligibleConsultancies(student: { country_iso2: string; destination: string; needsOnline?: boolean }) {
  return CONSULTANCIES
    .filter((c) => c.status === "approved" && c.is_active && c.deleted_at === null)
    .filter((c) => c.destinations.includes(student.destination))
    .filter((c) => !student.needsOnline || c.online)
    .filter((c) => c.operating_countries.includes(student.country_iso2) || c.online);
}

export const consultancyBySlug = (s: string) => {
  const c = CONSULTANCIES.find((x) => x.slug === s);
  return c && c.status === "approved" && c.is_active && c.deleted_at === null ? c : undefined; // 404 otherwise
};

export interface ConsultancyRec { consultancy: Consultancy; score: number; reasons: string[]; basis: "ai_explained" | "rule_only" }
export interface ConsultancyRecs { recommended: ConsultancyRec[]; sponsored: { consultancy: Consultancy; disclosure_text: "Sponsored" }[]; log_id: string; discarded: string[] }

const PARENT_OF: Record<string, string> = { "data-science": "computing", "computer-science": "computing", "cyber-security": "computing", "artificial-intelligence": "computing", mba: "business", finance: "business", marketing: "business", "public-health": "health", nursing: "health" };

export async function getConsultancyRecommendations(user: StudentUser): Promise<ConsultancyRecs> {
  await sleep(jitter(800));
  const candidates = eligibleConsultancies({ country_iso2: user.country.iso2, destination: "GB" });
  const wanted = new Set(user.preferences.subjects.map((s) => PARENT_OF[s] ?? s));
  const scored = candidates.map((c) => {
    const overlap = c.subjects.filter((s) => wanted.has(s)).length / Math.max(1, wanted.size);
    const local = c.country_iso2 === user.country.iso2 ? 1 : 0.6;
    const score = Math.round((c.priority / 100) * c.weight * (0.5 * overlap + 0.3 * local + 0.2 * (c.rating / 5)) * 100);
    return { c, score, overlap, local };
  }).sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name));
  const top = scored.slice(0, 5);

  // Mock LLM output — includes a fabricated consultancy that must be dropped (06 §4 acceptance 2).
  const raw = [
    ...top.map(({ c, local }) => ({
      id: c.id,
      reasons: [
        `Specialises in ${c.subjects.filter((s) => wanted.has(s)).join(" and ") || c.subjects[0]} applications, which matches your course goals.`,
        local === 1 ? `Has an office in ${c.city}, so you can meet in person.` : `Works with students from ${user.country.name} online.`,
        c.services.includes("Pre-CAS interview prep") ? "Offers Pre-CAS interview preparation." : `Rated ${c.rating.toFixed(1)} by ${c.reviews} students.`,
      ],
    })),
    { id: "01JFAKECONS000000000000000", name: "Fake Global Education Ltd", reasons: ["Guaranteed visa for every student."] },
  ];
  const { kept, discarded } = validateEntities(new Set(top.map((t) => t.c.id)), raw);
  const reasons = new Map(kept.map((k) => [k.id, k.reasons.map((r) => outcomeGuardrail(r).text)]));

  // Separate, approval-gated sponsored query. Never merged into `recommended`.
  const eligibleIds = new Set(candidates.map((c) => c.id));
  const sponsored = SPONSORED_PLACEMENTS.filter((p) => p.active)
    .map((p) => CONSULTANCIES.find((c) => c.slug === p.consultancy_slug)!)
    .filter((c) => eligibleIds.has(c.id))
    .map((c) => ({ consultancy: c, disclosure_text: "Sponsored" as const }));

  const log = writeLog({ scope: "consultancy", prompt_version: "consultancy_explain_v1", input_snapshot: { country: user.country.iso2, subjects: user.preferences.subjects, destination: "GB" },
    candidate_count: candidates.length, rule_ids: ["destination_match", "subject_overlap", "local_office", "rating"], discarded_entities: discarded.map((d) => ("name" in d ? String(d.name) : d.id)), guardrail_hits: 0 });

  return {
    recommended: top.map(({ c, score }) => ({ consultancy: c, score, reasons: reasons.get(c.id) ?? [], basis: reasons.has(c.id) ? "ai_explained" : "rule_only" })),
    sponsored, log_id: log.log_id, discarded: discarded.map((d) => ("name" in d ? String(d.name) : d.id)),
  };
}

/* ---------- counsellors (Phase 4) ---------- */
const CN: [string, string, string[], number, string[], number, boolean, string | null, string | null][] = [
  ["Sabina Shrestha", "Senior UK admissions counsellor", ["English", "Nepali"], 9, ["Postgraduate applications", "Pre-CAS interviews", "Computing"], 3500, true, "Kathmandu", "himalayan-pathways-education"],
  ["Rohan Mehta", "Visa and credibility interview coach", ["English", "Hindi"], 7, ["UKVI credibility interviews", "Funding evidence"], 4000, true, null, "ganga-global-education"],
  ["Adaeze Okafor", "Undergraduate and foundation specialist", ["English", "Igbo"], 6, ["Foundation routes", "Undergraduate", "Scholarships"], 3000, true, "Lagos", "lagos-gateway-admissions"],
  ["Tanvir Rahman", "Engineering admissions advisor", ["English", "Bengali"], 5, ["Engineering", "Postgraduate applications"], 2500, true, "Dhaka", "dhaka-horizons-education"],
  ["Emily Carter", "Independent UK admissions consultant", ["English"], 12, ["Personal statements", "MBA", "Russell-type universities"], 6000, true, null, null],
  ["Bikash Gurung", "Student finance and budgeting advisor", ["English", "Nepali"], 4, ["Budgeting", "Scholarships", "Living costs"], 2000, true, "Pokhara", "pokhara-student-hub"],
  ["Priyanka Nair", "MBA and business school coach", ["English", "Hindi", "Malayalam"], 10, ["MBA", "Business", "Interviews"], 5500, true, null, "mumbai-meridian-admissions"],
  ["James Whitfield", "Former university admissions officer", ["English"], 15, ["Pre-CAS interviews", "Personal statements", "Computing"], 7000, true, "Manchester", "northern-lights-student-advisory"],
];
export const COUNSELLORS: Counsellor[] = CN.map(([name, title, languages, years, specialisms, price, online, city, cslug], i) => ({
  id: `01JCOUN${String(i).padStart(19, "0")}`, name, title, languages, years, specialisms, rating: 4.4 + ((i * 3) % 6) / 10, reviews: 20 + i * 17,
  price_minor: price, currency: "GBP", online, in_person_city: city, next_available: ["2026-11-05", "2026-11-06", "2026-11-05", "2026-11-08", "2026-11-12", "2026-11-05", "2026-11-07", "2026-11-10"][i]!,
  bio: `${name} has ${years} years of experience helping international students apply to UK universities. ${specialisms[0]} is their main focus.`,
  hue: (i * 61) % 360, consultancy_slug: cslug,
}));
export const COUNSELLOR_SERVICES = [
  { id: "s30", name: "Shortlist review", minutes: 30, multiplier: 1 },
  { id: "s45", name: "Pre-CAS / UKVI mock interview", minutes: 45, multiplier: 1.4 },
  { id: "s60", name: "Full application strategy", minutes: 60, multiplier: 1.8 },
];
export const counsellorById = (id: string) => COUNSELLORS.find((c) => c.id === id);
