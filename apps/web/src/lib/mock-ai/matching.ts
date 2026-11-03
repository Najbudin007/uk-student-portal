/**
 * Mock of GET /api/v1/me/matches (06 §2). Deterministic code picks candidates and scores them with the
 * default rule weights; the mock "LLM" only explains the candidates it was given. One hallucinated course
 * is deliberately injected to exercise the entity validator.
 */
import { COURSES, universityBySlug, TODAY } from "../mock/data";
import type { CourseSearchItem, StudentUser } from "../mock/types";
import { eligibility, type Eligibility } from "../eligibility";
import { toSearchItem } from "../search";
import { cap, money, MONTHS_LONG } from "../format";
import { jitter, outcomeGuardrail, sleep, validateEntities, writeLog } from "./client";

export const MATCH_RULES = [
  { id: "subject_fit", label: "Subject fit", weight: 0.3 },
  { id: "eligibility", label: "Eligibility", weight: 0.25 },
  { id: "budget_fit", label: "Budget fit", weight: 0.2 },
  { id: "location_pref", label: "Location preference", weight: 0.1 },
  { id: "intake_fit", label: "Intake fit", weight: 0.1 },
  { id: "data_verified", label: "Data verified", weight: 0.05 },
] as const;

export type Band = "strong" | "possible" | "reach";
export interface Match {
  id: string; item: CourseSearchItem; score: number; band: Band;
  contributions: { rule: string; label: string; score: number; weight: number }[];
  eligibility: Eligibility;
  why_match: string[]; gaps: string[]; next_steps: { label: string; href: string }[];
  confidence: "high" | "medium" | "low"; explanation_basis: "ai_explained" | "rule_only";
}
export interface MatchesResponse { matches: Match[]; log_id: string; discarded: string[]; candidate_count: number }

export async function getMatches(user: StudentUser, opts: { aiDown?: boolean } = {}): Promise<MatchesResponse> {
  await sleep(jitter(900));
  const p = user.preferences;
  const budget = p.budget_tuition_max_minor;
  // 1. Candidate retrieval (SQL in Laravel MatchingService).
  const candidates = COURSES.filter((c) => c.status === "published")
    .filter((c) => !p.degree_level || c.degree_level === p.degree_level)
    .filter((c) => !p.subjects.length || c.subjects.some((s) => p.subjects.includes(s.slug) || p.subjects.includes(s.parent)))
    .map((c) => ({ c, u: universityBySlug(c.university_slug)!, item: toSearchItem(c) }))
    .filter(({ item }) => !budget || !item.tuition || item.tuition.amount_minor <= budget * 1.15)
    .slice(0, 300);

  // 2–3. Eligibility + deterministic scoring.
  const scored = candidates.map(({ c, u, item }) => {
    const e = eligibility(c, u, user);
    const subjectExact = c.subjects.some((s) => p.subjects.includes(s.slug));
    const eng = e.items.find((i) => i.kind === "english")!;
    const r: Record<string, number> = {
      subject_fit: subjectExact ? 1 : 0.6,
      eligibility: e.overall === "meets" ? 1 : e.overall === "unknown" || e.overall === "not_provided" ? 0.6 : eng.status === "gap" && eng.gaps.length === 1 ? 0.45 : 0.2,
      budget_fit: !budget || !item.tuition ? 0.5 : item.tuition.amount_minor <= budget ? 1 - (item.tuition.amount_minor / budget) * 0.3 : 0.25,
      location_pref: !p.cities.length ? 0.7 : p.cities.includes(u.city_slug) ? 1 : 0.3,
      intake_fit: !p.intake_month ? 0.7 : item.intakes.some((i) => i.month === p.intake_month) ? 1 : 0.4,
      data_verified: item.facts_verified ? 1 : 0.4,
    };
    const contributions = MATCH_RULES.map((rule) => ({ rule: rule.id, label: rule.label, weight: rule.weight, score: r[rule.id]! }));
    const score = Math.round(contributions.reduce((a, x) => a + x.weight * x.score, 0) * 100);
    const band: Band = score >= 75 ? "strong" : score >= 55 ? "possible" : "reach";
    return { id: c.id, c, u, item, e, score, band, contributions };
  }).sort((a, b) => b.score - a.score);

  // 4. Mock "LLM" explanation for the top 20 (plus one hallucinated entity to be discarded).
  const top = scored.slice(0, 20);
  type Raw = { id: string; name?: string; why_match: string[]; gaps: string[]; next_steps: Match["next_steps"]; confidence: Match["confidence"] };
  const raw: Raw[] = opts.aiDown ? [] : top.map(({ id, c, u, item, e }) => {
    const why: string[] = [];
    if (c.subjects.some((s) => p.subjects.includes(s.slug))) why.push(`${c.award} ${c.title} lines up directly with the subject you chose.`);
    if (budget && item.tuition && item.tuition.amount_minor <= budget) why.push(`Tuition of ${money(item.tuition.amount_minor)} is ${money(budget - item.tuition.amount_minor)} under your ${money(budget)} budget.`);
    if (p.intake_month && item.intakes.some((i) => i.month === p.intake_month)) why.push(`It has a ${MONTHS_LONG[p.intake_month - 1]} intake, matching your target start.`);
    if (c.has_placement) why.push("It includes an optional placement year, which can help with UK work experience.");
    if (c.scholarship_ids.length) why.push(`${u.short_name} lists scholarships you could apply for.`);
    const gaps = e.items.flatMap((i) => i.gaps);
    const steps: Match["next_steps"] = [];
    const eng = e.items.find((i) => i.kind === "english");
    if (eng?.action) steps.push({ label: eng.action.label, href: eng.action.href });
    if (e.items.find((i) => i.kind === "tuition_budget")?.status === "gap") steps.push({ label: "See scholarships", href: `/universities/${u.slug}?tab=scholarships` });
    steps.push({ label: "Practise a Pre-CAS interview", href: `/interviews/new?course=${c.id}` });
    return { id, why_match: why.slice(0, 3), gaps, next_steps: steps.slice(0, 2), confidence: item.facts_verified ? "high" : "medium" };
  });
  if (!opts.aiDown) raw.push({ id: "01JFAKECOURSE0000000000000", name: "MSc Data Science, Royal Imperial Institute of London", why_match: ["Guaranteed admission for Nepalese students."], gaps: [], next_steps: [], confidence: "high" });

  // 5. Validation: entity check + outcome guardrail.
  const { kept, discarded } = validateEntities(new Set(top.map((t) => t.id)), raw);
  let hits = 0;
  const explained = new Map(kept.map((k) => [k.id, { ...k, why_match: k.why_match.map((w) => { const g = outcomeGuardrail(w); if (g.hit) hits++; return g.text; }) }]));

  const matches: Match[] = top.map((t) => {
    const ex = explained.get(t.id);
    const fallbackWhy = t.contributions.filter((x) => x.score >= 0.9).map((x) => `${x.label}: strong`);
    return {
      id: t.id, item: t.item, score: t.score, band: t.band, contributions: t.contributions, eligibility: t.e,
      why_match: ex?.why_match.length ? ex.why_match : fallbackWhy, gaps: ex?.gaps ?? t.e.items.flatMap((i) => i.gaps),
      next_steps: ex?.next_steps ?? [], confidence: ex?.confidence ?? "medium", explanation_basis: ex ? "ai_explained" : "rule_only",
    };
  });

  // 6. Persist recommendation_logs.
  const log = writeLog({
    scope: "university_match", prompt_version: "matching_explain_v1",
    input_snapshot: { degree_level: p.degree_level, subjects: p.subjects, budget_minor: budget, intake_month: p.intake_month, ielts: user.test_scores[0]?.overall ?? null, as_of: TODAY },
    candidate_count: candidates.length, rule_ids: MATCH_RULES.map((r) => r.id),
    discarded_entities: discarded.map((d) => d.name ?? d.id), guardrail_hits: hits,
  });
  return { matches, log_id: log.log_id, discarded: discarded.map((d) => d.name ?? d.id), candidate_count: candidates.length };
}

export const bandLabel = (b: Band) => cap(b);
