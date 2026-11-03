/**
 * Mock AI interviewer + evaluator (07 §1). Text-mode stand-in for the realtime voice engine.
 * The planner personalises questions from verified course facts + student declarations; the turn engine
 * analyses each answer for follow-up triggers (vague answers, wrong tuition, sponsor contradictions,
 * settlement intent, agent-driven choices) — so testers can deliberately trip it and see it react.
 */
import { courseById, universityBySlug } from "../mock/data";
import type { Course, University } from "../mock/types";
import { money } from "../format";
import { jitter, outcomeGuardrail, sleep } from "./client";

export type InterviewTypeCode = "uk_university_credibility" | "uk_pre_cas" | "uk_ukvi_credibility" | "general_practice";
export const INTERVIEW_TYPES: { code: InterviewTypeCode; country: "GB"; name: string; minutes: string; who: string; explain: string; categories: Category[] }[] = [
  { code: "general_practice", country: "GB", name: "Warm-up", minutes: "5 min", who: "Practice", explain: "A short, friendly interview to get used to speaking about yourself and your plans.", categories: ["intro", "course_choice", "career"] },
  { code: "uk_university_credibility", country: "GB", name: "University credibility interview", minutes: "10–15 min", who: "Run by the university admissions team", explain: "The university checks that you've chosen the course for genuine reasons and can afford it.", categories: ["intro", "course_choice", "university_choice", "academic", "finances", "career", "ties"] },
  { code: "uk_pre_cas", country: "GB", name: "Pre-CAS interview", minutes: "10–20 min", who: "Run by the university before it issues your CAS", explain: "A deeper check before the university gives you a CAS (the reference you need for a Student visa). Expect questions on modules, costs and accommodation.", categories: ["intro", "course_choice", "course_content", "university_choice", "finances", "living_costs", "accommodation", "gap", "career", "ties"] },
  { code: "uk_ukvi_credibility", country: "GB", name: "UKVI credibility interview", minutes: "10–20 min", who: "Run by the Home Office (UKVI)", explain: "UK Visas and Immigration may interview you to confirm you're a genuine student. Focus on your intent, funding and plans after study.", categories: ["intro", "course_choice", "finances", "sponsor", "gap", "refusals", "career", "ties"] },
];

type Category = "intro" | "course_choice" | "university_choice" | "course_content" | "academic" | "finances" | "living_costs" | "accommodation" | "sponsor" | "gap" | "refusals" | "career" | "ties";

export interface Declarations { funding_source: "family" | "self" | "loan" | "scholarship"; sponsor_relation: string; gap_years: number; previous_refusals: boolean; home_country: string }
export interface InterviewContext { type: InterviewTypeCode; course_id: string; declarations: Declarations; mode: "text" | "voice" }
export interface Turn { role: "interviewer" | "student"; text: string; category?: Category; is_follow_up?: boolean; at: number }
export interface RedFlag { turn_index: number; severity: "high" | "medium"; text: string }
export interface SessionState { ctx: InterviewContext; plan: { category: Category; q: string }[]; cursor: number; followUpUsed: boolean; turns: Turn[]; flags: RedFlag[]; done: boolean }

function facts(courseId: string) {
  const c = courseById(courseId)!;
  const u = universityBySlug(c.university_slug)!;
  const tuition = c.fees.find((f) => f.type === "tuition_international")?.amount_minor ?? null;
  return { c, u, tuition, title: `${c.award} ${c.title}` };
}

function question(cat: Category, c: Course, u: University, d: Declarations, title: string): string {
  switch (cat) {
    case "intro": return "Good morning. Thank you for joining. To start, could you briefly introduce yourself and tell me about your most recent studies?";
    case "course_choice": return `Why have you chosen to study the ${title} rather than a similar course in ${d.home_country}?`;
    case "university_choice": return `Which other universities did you consider, and why did you choose ${u.name} in particular?`;
    case "course_content": return `Can you tell me about two modules on the ${title} and how they connect to what you studied before?`;
    case "academic": return "How do your previous studies prepare you for this level of study?";
    case "finances": return "What is the tuition fee for your first year, and how will it be paid?";
    case "living_costs": return `How much do you expect to spend each month on living costs in ${u.city}, and how did you work that out?`;
    case "accommodation": return `Where are you planning to live in ${u.city}, and have you looked at any options yet?`;
    case "sponsor": return `You said your ${d.sponsor_relation || "sponsor"} is supporting you. What do they do for work, and how long have they been saving for your studies?`;
    case "gap": return d.gap_years > 0 ? `I can see a gap of about ${d.gap_years} year${d.gap_years > 1 ? "s" : ""} since your last qualification. What have you been doing during that time?` : "What have you been doing since you finished your last qualification?";
    case "refusals": return d.previous_refusals ? "Our records show a previous visa refusal. Can you explain what happened and what has changed since?" : "Have you ever been refused a visa for the UK or any other country?";
    case "career": return "What do you plan to do after you finish the course?";
    case "ties": return `What will bring you back to ${d.home_country} after your studies?`;
  }
}

export function startInterview(ctx: InterviewContext): SessionState {
  const { c, u, title } = facts(ctx.course_id);
  const t = INTERVIEW_TYPES.find((x) => x.code === ctx.type)!;
  const plan = t.categories.filter((cat) => cat !== "gap" || ctx.declarations.gap_years > 0 || ctx.type === "uk_ukvi_credibility")
    .map((category) => ({ category, q: question(category, c, u, ctx.declarations, title) }));
  return { ctx, plan, cursor: 0, followUpUsed: false, turns: [{ role: "interviewer", text: plan[0]!.q, category: plan[0]!.category, at: Date.now() }], flags: [], done: false };
}

const money_re = /£?\s?(\d{1,3}(?:[,\s]\d{3})+|\d{4,6})(?:\s?(k|thousand))?/gi;
function amountsIn(text: string) {
  const out: number[] = [];
  for (const m of text.matchAll(money_re)) {
    let n = Number(m[1]!.replace(/[,\s]/g, ""));
    if (m[2]) n *= 1000;
    if (n >= 1000 && n <= 100000) out.push(n);
  }
  return out;
}
const RELATIONS = ["father", "mother", "uncle", "aunt", "brother", "sister", "parents", "cousin", "grandfather", "husband", "wife", "myself", "loan", "bank"];

/** Decide the interviewer's next line given the student's latest answer. */
export async function answer(state: SessionState, text: string, instant = false): Promise<SessionState> {
  if (!instant) await sleep(jitter(900));
  const s: SessionState = structuredClone(state);
  const { c, u, tuition } = facts(s.ctx.course_id);
  const cur = s.plan[s.cursor]!;
  const idx = s.turns.length;
  s.turns.push({ role: "student", text, category: cur.category, at: Date.now() });
  const lower = text.toLowerCase();
  const words = text.trim().split(/\s+/).length;
  let follow: string | null = null;

  if (cur.category === "finances" && tuition) {
    const stated = amountsIn(text);
    const close = stated.some((n) => Math.abs(n * 100 - tuition) / tuition <= 0.1);
    if (stated.length && !close) {
      s.flags.push({ turn_index: idx, severity: "high", text: `Stated tuition ${money(stated[0]! * 100)}; course tuition is ${money(tuition)}.` });
      follow = `You mentioned ${money(stated[0]! * 100)}. Are you sure that's the tuition fee for this course? Can you confirm the exact amount?`;
    } else if (!stated.length) follow = "Can you give me the exact figure for your first-year tuition?";
  }
  if (!follow && (cur.category === "finances" || cur.category === "sponsor")) {
    const declared = s.ctx.declarations.sponsor_relation.toLowerCase();
    const mentioned = RELATIONS.filter((r) => new RegExp(`\\b${r}\\b`).test(lower));
    if (declared && mentioned.length && !mentioned.some((m) => declared.includes(m) || m.includes(declared))) {
      s.flags.push({ turn_index: idx, severity: "high", text: `Funding source inconsistent: declared “${declared}”, answer mentions “${mentioned[0]}”.` });
      follow = `Earlier you told us your ${declared} is funding your studies, but now you mentioned your ${mentioned[0]}. Can you clarify who is paying?`;
    }
  }
  if (!follow && cur.category === "course_content") {
    const hit = c.modules.some((m) => m.name.toLowerCase().split(/\s+/).filter((w) => w.length > 4).some((w) => lower.includes(w)));
    if (!hit) { follow = "Can you name any specific module from the course structure?"; s.flags.push({ turn_index: idx, severity: "medium", text: "Could not name any module from the course." }); }
  }
  if (!follow && /\b(settle|permanent(ly)?|pr\b|stay in (the )?uk|never come back|work here forever)\b/i.test(text)) {
    s.flags.push({ turn_index: idx, severity: "high", text: "Answer suggests intent to settle in the UK rather than study." });
    follow = "You mentioned staying in the UK. What exactly are your plans once your course and any graduate work period end?";
  }
  if (!follow && /\b(agent|consultan(t|cy)) (told|chose|suggested|said)\b/i.test(text)) {
    s.flags.push({ turn_index: idx, severity: "medium", text: "Choice of university appears driven by an agent rather than the student." });
    follow = "I understand your consultancy suggested it. But what made you personally decide this course was right for you?";
  }
  if (!follow && cur.category === "university_choice" && !lower.includes(u.city.toLowerCase()) && !lower.includes(u.short_name.toLowerCase().split(" ")[0]!)) {
    follow = `What specifically about ${u.short_name} or ${u.city} attracted you?`;
  }
  if (!follow && words < 12) follow = "Could you expand on that a little? A specific example would help.";

  if (follow && !s.followUpUsed) {
    s.followUpUsed = true;
    s.turns.push({ role: "interviewer", text: outcomeGuardrail(follow).text, category: cur.category, is_follow_up: true, at: Date.now() });
    return s;
  }
  s.cursor++;
  s.followUpUsed = false;
  if (s.cursor >= s.plan.length) {
    s.done = true;
    s.turns.push({ role: "interviewer", text: "Thank you, that's all my questions. Your feedback report will be ready in a moment.", at: Date.now() });
    return s;
  }
  const ack = ["Thank you.", "Okay.", "I see.", "Thank you for explaining."][s.cursor % 4];
  const nxt = s.plan[s.cursor]!;
  s.turns.push({ role: "interviewer", text: `${ack} ${nxt.q}`, category: nxt.category, at: Date.now() });
  return s;
}

/* ---------- evaluation (rubric uk_credibility_v1) ---------- */
export const RUBRIC = [
  { key: "knowledge", label: "Course & university knowledge", weight: 0.2 },
  { key: "rationale", label: "Rationale & career plan", weight: 0.2 },
  { key: "financial", label: "Financial understanding", weight: 0.15 },
  { key: "consistency", label: "Consistency", weight: 0.15 },
  { key: "intent", label: "Genuine intent", weight: 0.15 },
  { key: "communication", label: "Communication", weight: 0.15 },
] as const;

export interface InterviewReport {
  overall: number; criteria: { key: string; label: string; score: number; weight: number; note: string }[];
  red_flags: RedFlag[]; strengths: string[]; improvements: string[];
  model_answers: { question: string; yours: string; model: string }[];
  metrics: { answers: number; avg_words: number; filler_ratio: number; follow_ups: number };
  transcript: Turn[]; course_title: string; university: string; type_name: string;
}

const FILLERS = /\b(um+|uh+|like|basically|actually|you know|so yeah)\b/gi;

export async function evaluate(s: SessionState, instant = false): Promise<InterviewReport> {
  if (!instant) await sleep(jitter(2200));
  const { c, u, tuition, title } = facts(s.ctx.course_id);
  const answers = s.turns.filter((t) => t.role === "student");
  const all = answers.map((a) => a.text.toLowerCase()).join(" ");
  const words = all.split(/\s+/).filter(Boolean).length;
  const avg = words / Math.max(1, answers.length);
  const fillers = (all.match(FILLERS) ?? []).length / Math.max(1, words);
  const modulesNamed = c.modules.filter((m) => m.name.toLowerCase().split(/\s+/).some((w) => w.length > 4 && all.includes(w))).length;
  const tuitionRight = tuition ? answers.some((a) => a.category === "finances" && amountsIn(a.text).some((n) => Math.abs(n * 100 - tuition) / tuition <= 0.1)) : false;
  const high = s.flags.filter((f) => f.severity === "high").length;
  const clamp = (n: number) => Math.max(20, Math.min(96, Math.round(n)));
  const sc = {
    knowledge: clamp(45 + modulesNamed * 15 + (all.includes(u.city.toLowerCase()) ? 10 : 0) + (all.includes(c.title.toLowerCase().split(" ")[0]!) ? 8 : 0)),
    rationale: clamp(40 + (/\b(because|so that|in order to|which will)\b/.test(all) ? 15 : 0) + (/\b(career|job|role|engineer|analyst|manager|company)\b/.test(all) ? 18 : 0) + Math.min(15, avg / 3)),
    financial: clamp(35 + (tuitionRight ? 35 : 0) + (/\b(living|rent|month)\b/.test(all) ? 12 : 0) + (/\b(saving|savings|bank|statement|deposit)\b/.test(all) ? 10 : 0) - s.flags.filter((f) => f.text.startsWith("Stated tuition")).length * 15),
    consistency: clamp(92 - s.flags.filter((f) => f.text.includes("inconsistent")).length * 30 - s.flags.filter((f) => f.text.startsWith("Stated tuition")).length * 15),
    intent: clamp(70 + (/\b(return|come back|go back|home country|family business)\b/.test(all) ? 15 : 0) - s.flags.filter((f) => f.text.includes("settle")).length * 35),
    communication: clamp(80 - fillers * 400 + (avg > 25 ? 8 : avg < 12 ? -20 : 0)),
  };
  const criteria = RUBRIC.map((r) => ({ key: r.key, label: r.label, weight: r.weight, score: sc[r.key],
    note: { knowledge: modulesNamed ? `You named ${modulesNamed} module${modulesNamed > 1 ? "s" : ""} correctly.` : "You didn't mention any specific modules.",
      rationale: "Link your previous studies, this course and a specific job title in one clear story.",
      financial: tuitionRight ? "You stated the correct tuition fee." : `Know your exact tuition (${tuition ? money(tuition) : "see course page"}) and monthly living costs.`,
      consistency: s.flags.some((f) => f.text.includes("inconsistent")) ? "Some answers contradicted each other or your declarations." : "Your answers were consistent.",
      intent: s.flags.some((f) => f.text.includes("settle")) ? "Some answers suggested you might not return home." : "Your plans after study sound clear.",
      communication: fillers > 0.03 ? "Reduce filler words such as “um” and “like”." : "Clear and well-paced answers." }[r.key] }));
  const overall = Math.round(criteria.reduce((a, x) => a + x.score * x.weight, 0));
  const weakest = answers.map((a) => ({ a, cat: a.category })).filter((x) => x.cat === "finances" || x.cat === "course_content" || x.a.text.split(/\s+/).length < 15).slice(0, 2);
  const model = (cat?: Category) => {
    const m1 = c.modules[0]?.name, m2 = c.modules[3]?.name ?? c.modules[1]?.name;
    if (cat === "finances") return `My first-year tuition is ${tuition ? money(tuition) : "the published fee"}. I have already paid the deposit, and the remaining amount will be paid by my ${s.ctx.declarations.sponsor_relation || "family"} from savings that have been held for over 28 days. I've also budgeted around ${money(u.living_cost_guidance.amount_minor)} a month for living costs in ${u.city}, excluding rent.`;
    if (cat === "course_content") return `Two modules that interest me are ${m1} and ${m2}. In my bachelor's I studied related topics, so ${m1} builds directly on that, and ${m2} gives me skills I need for my career goal.`;
    return `I chose the ${title} at ${u.name} because its modules — for example ${m1} — match my background and the role I want after graduating. I compared it with similar courses and ${u.short_name} offered the best balance of content, cost and location for me.`;
  };
  return {
    overall, criteria, red_flags: s.flags,
    strengths: criteria.filter((x) => x.score >= 70).map((x) => `${x.label}: ${x.note}`),
    improvements: criteria.filter((x) => x.score < 70).map((x) => `${x.label}: ${x.note}`),
    model_answers: weakest.map(({ a, cat }) => ({ question: s.turns[s.turns.indexOf(a) - 1]?.text ?? "", yours: a.text, model: model(cat) })),
    metrics: { answers: answers.length, avg_words: Math.round(avg), filler_ratio: Math.round(fillers * 100) / 100, follow_ups: s.turns.filter((t) => t.is_follow_up).length },
    transcript: s.turns, course_title: title, university: u.name, type_name: INTERVIEW_TYPES.find((t) => t.code === s.ctx.type)!.name,
  };
}

/** Scripted session used for /interviews/demo/report so the report screen can be reviewed without playing. */
export async function demoReport(courseId: string): Promise<InterviewReport> {
  let s = startInterview({ type: "uk_pre_cas", course_id: courseId, mode: "text", declarations: { funding_source: "family", sponsor_relation: "father", gap_years: 1, previous_refusals: false, home_country: "Nepal" } });
  const script = [
    "I'm Asha Gurung from Kathmandu. I finished my BSc CSIT at Tribhuvan University last year with 72 percent, and I've been working as a junior developer since then.",
    "Because the UK master's is one year and the course is more practical, with industry projects, which will help my career in software.",
    "I'm not sure of the names, it's about algorithms and programming.",
    "Advanced Algorithms and Machine Learning. I did a machine learning project in my final year.",
    "I also looked at Pennine Met and Northbridge, but Irwell Valley had lower fees and a good placement option in Manchester.",
    "The tuition is around 15,000 pounds and my uncle will pay.",
    "Sorry, it's 17,000. My father is paying, from his business savings.",
    "Around 600 pounds per month, I checked the university website.",
    "Riverside Halls, en-suite room.",
    "I worked as a junior developer at a software company in Lalitpur.",
    "I want to work as a software engineer, maybe come back to Nepal and work in a fintech company.",
    "My parents and my family business are in Kathmandu, and I have a job offer to return to.",
  ];
  for (const line of script) { if (s.done) break; s = await answer(s, line, true); }
  await sleep(jitter(600));
  return evaluate(s, true);
}
