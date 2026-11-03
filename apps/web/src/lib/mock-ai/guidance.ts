import { courseById, universityBySlug } from "../mock/data";
import type { StudentUser } from "../mock/types";
import { eligibility } from "../eligibility";
import { money } from "../format";
import { jitter, outcomeGuardrail, sleep, writeLog } from "./client";

export interface CourseGuidance { points: { text: string; basis: "verified" | "estimate" }[]; next_steps: { label: string; href: string }[]; log_id: string }

/** Mock of a per-course "how to strengthen your application" explanation. Uses only verified facts it was given. */
export async function courseGuidance(courseId: string, user: StudentUser): Promise<CourseGuidance> {
  await sleep(jitter(700));
  const c = courseById(courseId)!;
  const u = universityBySlug(c.university_slug)!;
  const e = eligibility(c, u, user);
  const points: CourseGuidance["points"] = [];
  const next: CourseGuidance["next_steps"] = [];
  const eng = e.items.find((i) => i.kind === "english");
  if (eng?.status === "gap") {
    points.push({ text: `Your ${eng.gaps[0]?.split(":")[0]?.toLowerCase() ?? "English"} score is below this course's published minimum. Closing this gap is the most important next step.`, basis: "verified" });
    if (eng.action) next.push({ label: eng.action.label, href: eng.action.href });
  } else if (eng?.status === "meets") points.push({ text: "Your IELTS scores meet the published minimum in every skill.", basis: "verified" });
  const tu = e.items.find((i) => i.kind === "tuition_budget");
  if (tu?.status === "gap") points.push({ text: `Tuition is ${tu.gaps[0]}. Look at the scholarships listed for this course, or similar courses in cheaper cities.`, basis: "verified" });
  const living = u.living_cost_guidance.amount_minor * 12;
  points.push({ text: `Plan for roughly ${money(living)} a year in living costs in ${u.city}, on top of rent. Visa officers often ask about this.`, basis: "estimate" });
  const mod = c.modules.find((m) => m.core && m.name !== "Dissertation");
  if (mod) points.push({ text: `In your personal statement and interview, mention a core module such as “${mod.name}” and why it fits your career plan.`, basis: "verified" });
  next.push({ label: "Practise a Pre-CAS interview for this course", href: `/interviews/new?course=${c.id}` });
  const safe = points.map((p) => ({ ...p, text: outcomeGuardrail(p.text).text }));
  const log = writeLog({ scope: "course_guidance", prompt_version: "course_guidance_v1", input_snapshot: { course_id: c.id, english_status: eng?.status, budget_status: tu?.status }, candidate_count: 1, rule_ids: ["eligibility_v1"], discarded_entities: [], guardrail_hits: 0 });
  return { points: safe, next_steps: next, log_id: log.log_id };
}
