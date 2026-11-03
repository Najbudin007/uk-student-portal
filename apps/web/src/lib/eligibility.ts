/**
 * Deterministic stand-in for GET /courses/{id}/eligibility and /cost-estimate (04 §6.2).
 * Statuses: meets | gap | unknown | not_provided. overall = worst mandatory item (gap > unknown > meets).
 */
import { TODAY } from "./mock/data";
import type { AccommodationOption, Course, EligibilityStatus, Skill, StudentUser, University } from "./mock/types";
import { band, cap, SKILLS, money } from "./format";

export interface EligibilityItem {
  kind: "english" | "academic" | "tuition_budget" | "deadline";
  label: string; status: EligibilityStatus; required: string; yours: string; gaps: string[];
  basis: "verified" | "estimate"; action?: { label: string; href: string };
}
export interface Eligibility { overall: EligibilityStatus; items: EligibilityItem[] }

const ORDER: Record<EligibilityStatus, number> = { gap: 3, unknown: 2, not_provided: 1, meets: 0 };

export function eligibility(course: Course, uni: University, user: StudentUser): Eligibility {
  const items: EligibilityItem[] = [];
  const score = user.test_scores.find((t) => t.test === "ielts_academic") ?? user.test_scores.find((t) => t.test === "pte_academic");
  const req = course.requirements.english.find((e) => e.test === (score?.test ?? "ielts_academic") && e.provenance.status !== "unverified");

  if (!score) {
    items.push({ kind: "english", label: "English test", status: "not_provided", required: req ? `IELTS ${band(req.overall)}` : "—", yours: "Not added", gaps: [], basis: "verified", action: { label: "Add your score", href: "/account#scores" } });
  } else if (!req) {
    items.push({ kind: "english", label: "English test", status: "unknown", required: uni.general_english ? `General guidance: IELTS ${band(uni.general_english.overall)}` : "Not published", yours: `${score.test === "ielts_academic" ? "IELTS" : "PTE"} ${score.overall}`, gaps: ["The university hasn't published a course-level requirement. Check with them before applying."], basis: "estimate" });
  } else {
    const isIelts = score.test === "ielts_academic";
    const fmt = (n: number) => (isIelts ? band(n) : String(n));
    const gaps: string[] = [];
    if (score.overall < req.overall) gaps.push(`Overall: you need ${fmt(req.overall)}, you have ${fmt(score.overall)}`);
    let weakest: Skill | null = null;
    for (const s of SKILLS) if (score.components[s] < req.components[s]) { gaps.push(`${cap(s)}: you need ${fmt(req.components[s])}, you have ${fmt(score.components[s])}`); weakest ??= s; }
    items.push({
      kind: "english", label: isIelts ? "IELTS Academic" : "PTE Academic", status: gaps.length ? "gap" : "meets",
      required: `${fmt(req.overall)} overall, ${fmt(Math.min(...Object.values(req.components)))}+ each${req.components.writing > Math.min(...Object.values(req.components)) ? ` (writing ${fmt(req.components.writing)})` : ""}`,
      yours: `${fmt(score.overall)} overall · ${SKILLS.map((s) => `${s[0]!.toUpperCase()} ${fmt(score.components[s])}`).join(" ")}`,
      gaps, basis: req.provenance.status === "verified" ? "verified" : "estimate",
      action: weakest ? { label: `Practise ${weakest}`, href: `/prep/ielts?skill=${weakest}` } : undefined,
    });
  }

  const q = user.preferences.qualification;
  const countryRow = course.requirements.academic.find((a) => a.source_country === user.country.iso2 && a.provenance.status !== "unverified");
  if (!q) items.push({ kind: "academic", label: "Academic", status: "not_provided", required: countryRow?.description ?? "See entry requirements", yours: "Not added", gaps: [], basis: "verified", action: { label: "Add your qualification", href: "/profile" } });
  else if (!countryRow || countryRow.min_grade_normalised === undefined)
    items.push({ kind: "academic", label: "Academic", status: "unknown", required: `No published equivalent for ${user.country.name}`, yours: `${q.name}, ${q.grade_text}`, gaps: ["We only compare against country-specific requirements the university publishes."], basis: "verified" });
  else {
    const ok = q.grade_normalised >= countryRow.min_grade_normalised;
    items.push({ kind: "academic", label: "Academic", status: ok ? "meets" : "gap", required: countryRow.description.replace(/^[A-Za-z]+: /, ""), yours: `${q.name}, ${q.grade_text}`, gaps: ok ? [] : [`You need about ${countryRow.min_grade_normalised}%, you have ${q.grade_normalised}%`], basis: "verified" });
  }

  const tuition = course.fees.find((f) => f.type === "tuition_international" && f.provenance.status !== "unverified");
  const budget = user.preferences.budget_tuition_max_minor;
  if (budget === null) items.push({ kind: "tuition_budget", label: "Tuition budget", status: "not_provided", required: tuition ? money(tuition.amount_minor) : "—", yours: "Not set", gaps: [], basis: "verified", action: { label: "Set a budget", href: "/profile" } });
  else if (!tuition) items.push({ kind: "tuition_budget", label: "Tuition budget", status: "unknown", required: "Not published", yours: money(budget), gaps: [], basis: "estimate" });
  else {
    const ok = tuition.amount_minor <= budget;
    items.push({ kind: "tuition_budget", label: "Tuition budget", status: ok ? "meets" : "gap", required: `${money(tuition.amount_minor)} / year`, yours: `${money(budget)} / year`, gaps: ok ? [] : [`${money(tuition.amount_minor - budget)} over your budget`], basis: "verified" });
  }

  const open = course.intakes.filter((i) => !i.application_deadline || i.application_deadline >= TODAY);
  items.push({ kind: "deadline", label: "Application window", status: open.length ? "meets" : "gap", required: open.length ? "Open intake available" : "No open intake", yours: TODAY, gaps: open.length ? [] : ["All listed deadlines have passed"], basis: "verified" });

  const overall = items.filter((i) => i.kind !== "deadline" || i.status === "gap").reduce<EligibilityStatus>((w, i) => (ORDER[i.status] > ORDER[w] ? i.status : w), "meets");
  return { overall, items };
}

export interface CostLine { key: string; label: string; amount_minor: number; basis: "verified" | "estimate"; note?: string; informational?: boolean }

export function costEstimate(course: Course, uni: University, opt?: { accommodation?: AccommodationOption; room?: number }) {
  const lines: CostLine[] = [];
  const tuition = course.fees.find((f) => f.type === "tuition_international" && f.provenance.status !== "unverified");
  if (tuition) lines.push({ key: "tuition", label: `Tuition (${tuition.provenance.academic_year})`, amount_minor: tuition.amount_minor, basis: tuition.provenance.status === "verified" ? "verified" : "estimate" });
  for (const f of course.fees.filter((x) => ["bench", "lab", "placement"].includes(x.type)))
    lines.push({ key: f.type, label: `${cap(f.type)} fee`, amount_minor: f.amount_minor, basis: "verified", note: f.notes ?? undefined });
  const deposit = course.fees.find((f) => f.type === "deposit");
  if (deposit) lines.push({ key: "deposit", label: "Deposit (part of tuition)", amount_minor: deposit.amount_minor, basis: "verified", informational: true, note: "Paid upfront, then deducted from tuition" });
  const acc = opt?.accommodation ?? uni.accommodation[0];
  if (acc) {
    const room = acc.room_types[opt?.room ?? 1] ?? acc.room_types[0]!;
    lines.push({ key: "accommodation", label: `${acc.name} · ${room.room_type}`, amount_minor: room.weekly_minor * room.contract_weeks, basis: "verified", note: `${money(room.weekly_minor)}/week × ${room.contract_weeks} weeks` });
  } else {
    lines.push({ key: "accommodation", label: "Private rent (no university accommodation)", amount_minor: 650_00 * 12, basis: "estimate", note: "Typical city rent, estimate" });
  }
  const months = Math.min(course.duration_months, 12);
  lines.push({ key: "living", label: "Living costs (excluding rent)", amount_minor: uni.living_cost_guidance.amount_minor * months, basis: "estimate", note: `${money(uni.living_cost_guidance.amount_minor)}/month × ${months} months, ${uni.city} guidance` });
  const total = lines.filter((l) => !l.informational).reduce((a, l) => a + l.amount_minor, 0);
  return { lines, total };
}
