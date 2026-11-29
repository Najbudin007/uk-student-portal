/**
 * Interview engine — destination-agnostic logic shared by the browser and the server routes.
 *  - planInterview: builds the question plan from destination config + the student's application
 *  - analyseAnswer: deterministic red-flag checks run on every answer (used with or without Claude)
 *  - deliveryMetrics, scoreToReadiness, guardrail
 *  - localFollowUp / localEvaluate: the offline engine used when no Claude credentials are configured
 */
import type {
  ApplicationProfile, Category, CriterionKey, CriterionScore, DeliveryMetrics, Exchange, InterviewReport, InterviewType,
  InterviewTypeCode, PlannedQuestion, QuestionFeedback, Readiness, RedFlag, SessionConfig,
} from "./types";
import * as GB from "./destinations/gb";

/* ---------------- destination lookup ---------------- */
export const DESTINATIONS = { GB } as const;
export const destination = (_country = "GB") => GB;
export const interviewType = (code: InterviewTypeCode): InterviewType => GB.INTERVIEW_TYPES.find((t) => t.code === code)!;

/* ---------------- rubric (07 §1.5, uk_credibility_v1) ---------------- */
export const RUBRIC: { key: CriterionKey; label: string; weight: number; signals: string }[] = [
  { key: "knowledge", label: "Course & university knowledge", weight: 0.2, signals: "Accurate modules, course length, location and facts that match the application" },
  { key: "rationale", label: "Rationale & career plan", weight: 0.2, signals: "Coherent link between background, this course, this university and a specific career goal" },
  { key: "financial", label: "Financial understanding", weight: 0.15, signals: "Knows tuition, deposit, living costs, sponsor and funding source; figures consistent" },
  { key: "consistency", label: "Consistency", weight: 0.15, signals: "No contradictions with earlier answers or with the application" },
  { key: "intent", label: "Genuine student intent", weight: 0.15, signals: "Clear study motive, credible plan after study, no settlement or work-driven red flags" },
  { key: "communication", label: "Communication", weight: 0.15, signals: "Clear, direct, well-structured spoken answers in own words (not an English test score)" },
];

/* ---------------- utils ---------------- */
export function formatMoney(minor: number | null | undefined, currency = "GBP") {
  if (minor == null) return "not provided";
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(minor / 100);
}
export const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fill(template: string, p: ApplicationProfile) {
  const map: Record<string, string> = {
    first_name: GB.firstName(p), home_country: p.home_country || "your home country", home_city: p.home_city || "your home city",
    university: p.university || "this university", course: p.course || "this course", city: p.city || "the city",
    intake: p.intake || "the next intake", course_length: p.course_length || "the course",
    tuition: formatMoney(p.tuition_minor, p.currency), deposit: formatMoney(p.deposit_paid_minor, p.currency),
    sponsor: p.sponsor_relation || "sponsor", prev_qual: p.previous_qualification || "previous qualification",
    completed_year: p.completed_year ? String(p.completed_year) : "", english_test: p.english_test || "your English test",
  };
  return template.replace(/\{(\w+)\}/g, (_, k: string) => map[k] ?? "");
}

/** Builds the question plan. Recorded platforms shuffle after the intro; live interviews follow a natural order. */
export function planInterview(code: InterviewTypeCode, p: ApplicationProfile, seed: string): PlannedQuestion[] {
  const t = interviewType(code);
  const rnd = seeded(seed);
  let cats = [...t.categories[p.level]];
  // Personalise the category list: only ask about a study gap if there is one; dependants only if relevant to the route.
  const gapYears = p.completed_year ? new Date().getUTCFullYear() - p.completed_year : 0;
  if (cats.includes("study_gap") && gapYears < 1 && !p.gap_explanation) cats = cats.filter((c) => c !== "study_gap");
  if (t.shuffle) {
    const [first, ...rest] = cats;
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j]!, rest[i]!]; }
    cats = [first!, ...rest];
  }
  return cats.map((category, i) => {
    const variants = GB.QUESTION_BANK[category].filter((v) => (!v.level || v.level === p.level) && (!v.when || v.when(p)));
    const v = variants[Math.floor(rnd() * variants.length)] ?? GB.QUESTION_BANK[category][0]!;
    return { id: `q${i + 1}`, category, text: fill(v.text, p) };
  });
}

/* ---------------- guardrail (rule 6) ---------------- */
const BANNED = [
  /\byou will (definitely |certainly )?(pass|be admitted|be accepted|get (in|an offer|a visa|the visa|your cas))\b/i,
  /\bguarantee(d|s)?\b/i, /\b100% (chance|visa|success|pass)\b/i, /\bsure to (pass|get)\b/i, /\bdefinitely (pass|get|be accepted)\b/i,
  /\byour visa will be (approved|granted)\b/i,
];
export function guardrail(text: string, fallback = "This is practice feedback only. It does not predict a real interview or visa decision.") {
  return BANNED.some((r) => r.test(text)) ? fallback : text;
}

/* ---------------- deterministic answer analysis ---------------- */
const MONEY_RE = /(?:£|gbp|pounds?)?\s?(\d{1,3}(?:[,\s]\d{3})+|\d+(?:\.\d+)?)\s?(k|thousand|lakh)?\s?(?:£|gbp|pounds?)?/gi;
/** Amounts in pounds mentioned in an answer (≥ 100). */
export function amountsIn(text: string) {
  const out: number[] = [];
  for (const m of text.matchAll(MONEY_RE)) {
    let n = Number(m[1]!.replace(/[,\s]/g, ""));
    if (m[2]?.toLowerCase() === "k" || m[2]?.toLowerCase() === "thousand") n *= 1000;
    if (m[2]?.toLowerCase() === "lakh") continue; // local currency, not comparable
    if (/^(19|20)\d\d$/.test(m[1]!) && !/£|pound|gbp|k\b|thousand/i.test(m[0])) continue; // a year, not money
    if (n >= 100 && n <= 500000) out.push(n);
  }
  return out;
}
const RELATIONS = ["father", "mother", "dad", "mum", "mom", "parents", "uncle", "aunt", "brother", "sister", "cousin", "grandfather", "grandmother", "husband", "wife", "myself", "loan", "bank loan", "scholarship"];
const near = (a: number, b: number, pct = 0.1) => b > 0 && Math.abs(a - b) / b <= pct;

export interface AnswerSignals { flags: Omit<RedFlag, "exchange_index">[]; follow_up: string | null }

export function maintenancePerMonth(p: ApplicationProfile) {
  return /london/i.test(p.city) ? 1529 : 1171;
}

/** Rule-based checks on one answer. Returns red flags and (optionally) the follow-up a live interviewer would ask. */
export function analyseAnswer(p: ApplicationProfile, ex: Pick<Exchange, "category" | "answer" | "question" | "timed_out">, prior: Exchange[] = []): AnswerSignals {
  const flags: AnswerSignals["flags"] = [];
  const follow: string[] = [];
  const text = ex.answer.trim();
  const lower = text.toLowerCase();
  const n = words(text);

  if (!text) {
    flags.push({ severity: "medium", text: `No answer given to the ${GB.CATEGORY_LABEL[ex.category].toLowerCase()} question.` });
    return { flags, follow_up: "Take your time. Could you answer the question, even briefly?" };
  }

  const tuition = p.tuition_minor ? p.tuition_minor / 100 : null;
  const deposit = p.deposit_paid_minor ? p.deposit_paid_minor / 100 : 0;
  const scholarship = p.scholarship_minor ? p.scholarship_minor / 100 : 0;
  const amounts = amountsIn(text);

  if ((ex.category === "finances" || /\b(tuition|course fee|fees)\b/.test(lower)) && tuition) {
    const big = amounts.filter((a) => a >= 3000);
    // Balance/deposit/scholarship figures only count as plausible when the answer actually talks about them.
    const explainsParts = /\b(balance|remaining|rest|left|after|deposit|paid|scholarship|bursary|discount|loan)\b/.test(lower);
    const plausible = explainsParts
      ? [tuition, tuition - deposit, tuition - scholarship, tuition - deposit - scholarship, deposit, scholarship].filter((x) => x > 0)
      : [tuition];
    const wrong = big.filter((a) => !plausible.some((x) => near(a, x, 0.05)) && !near(a, tuition + maintenancePerMonth(p) * 9, 0.15) && a < tuition * 3);
    if (big.length && wrong.length === big.length) {
      flags.push({ severity: "high", text: `Stated ${formatMoney(wrong[0]! * 100)} as the fee; your application says tuition is ${formatMoney(p.tuition_minor)}.` });
      follow.push(`You said ${formatMoney(wrong[0]! * 100)}. Is that the tuition fee for your first year? What is the exact amount?`);
    } else if (ex.category === "finances" && !big.length) {
      follow.push("Can you give me the exact figure for your first-year tuition, and how much you've already paid?");
    }
  }

  if (ex.category === "living_costs") {
    const monthly = amounts.filter((a) => a >= 150 && a <= 5000);
    const req = maintenancePerMonth(p);
    if (monthly.length && Math.max(...monthly) < req * 0.45 && !/rent|accommodation/.test(lower)) {
      flags.push({ severity: "medium", text: `Monthly budget of ${formatMoney(Math.max(...monthly) * 100)} looks very low for ${p.city || "the UK"}. The visa maintenance figure is £${req.toLocaleString("en-GB")} a month.` });
      follow.push(`Does ${formatMoney(Math.max(...monthly) * 100)} a month include your rent? How did you arrive at that number?`);
    } else if (!monthly.length) {
      follow.push(`Roughly how much will you spend each month in ${p.city || "the city"}, and on what?`);
    }
  }

  if (ex.category === "finances" || ex.category === "sponsor") {
    const declared = p.sponsor_relation.toLowerCase().trim();
    const mentioned = RELATIONS.filter((r) => new RegExp(`\\b${r}\\b`).test(lower));
    const synonyms: Record<string, string[]> = { father: ["dad", "parents"], mother: ["mum", "mom", "parents"], parents: ["father", "mother", "dad", "mum", "mom"], myself: ["self", "i"] };
    const ok = (m: string) => declared.includes(m) || m.includes(declared) || (synonyms[declared] ?? []).includes(m) || (synonyms[m] ?? []).includes(declared);
    if (declared && p.funding_source !== "mixed" && mentioned.length && !mentioned.some(ok)) {
      flags.push({ severity: "high", text: `Funding story changed: your application names your ${declared} as sponsor, but this answer mentions your ${mentioned[0]}.` });
      follow.push(`In your application you said your ${declared} is funding your studies, but now you mentioned your ${mentioned[0]}. Who exactly is paying?`);
    }
  }

  if (/\b(settle|settlement|permanent(ly)?|permanent residen\w*|\bpr\b|ilr|stay in (the )?uk (forever|permanently)|never (come|go) back|citizenship)\b/i.test(text)) {
    flags.push({ severity: "high", text: "Answer suggests an intention to settle in the UK rather than to study." });
    follow.push("You mentioned staying in the UK long term. What exactly are your plans once your course ends?");
  }
  if (/\b(agent|consultan(t|cy)|counsel+or)\b.*\b(told|chose|choose|suggested|said|selected|recommended)\b/i.test(text)) {
    flags.push({ severity: "medium", text: "The choice of university or course sounds like it was made by an agent rather than by you." });
    follow.push("I understand your agent recommended it. But why did you personally decide this was the right course for you?");
  }
  if (/\b(main(ly)? (reason|purpose) is (to )?work|come to work|earn money|send money home|pay (back )?(the )?loan by working)\b/i.test(text)) {
    flags.push({ severity: "high", text: "Answer suggests work, not study, is the main reason for coming to the UK." });
    follow.push("Is your main purpose to study or to work? How will you manage your studies alongside any job?");
  }
  if (ex.category === "visa_rules" || /\bhours?\b.*\bwork|work\b.*\bhours?\b/i.test(text)) {
    const hrs = [...text.matchAll(/(\d{2})\s*(?:hours|hrs)/gi)].map((m) => Number(m[1]));
    if (hrs.some((h) => h > 20) || /\bfull[- ]time (job|work)\b.*\bterm\b|\bterm\b.*\bfull[- ]time (job|work)\b/i.test(text)) {
      flags.push({ severity: "high", text: "Said you would work more than 20 hours a week in term time, which breaks Student visa conditions." });
      follow.push("How many hours exactly are you permitted to work during term time on a Student visa?");
    }
  }
  if ((ex.category === "dependants" || /\b(bring|come with)\b.*\b(wife|husband|spouse|child|children|son|daughter)\b/i.test(text)) && /\b(bring|come with|join me)\b/i.test(text) && !/\b(not|won't|will not|no)\b/i.test(text)) {
    flags.push({ severity: "high", text: "Planning to bring family, but dependants are only allowed on postgraduate research courses." });
    follow.push("Are you aware of the rules on bringing family members for your course level?");
  }
  if (ex.category === "course_content" && p.modules.length) {
    const hit = p.modules.some((m) => m.toLowerCase().split(/[\s,&-]+/).filter((w) => w.length > 4).some((w) => lower.includes(w)));
    if (!hit) {
      flags.push({ severity: "medium", text: "Could not name any module from the course." });
      follow.push("Can you name any specific module from the course structure?");
    }
  }
  if (ex.category === "why_university" && p.university) {
    const uniWords = p.university.toLowerCase().split(/\s+/).filter((w) => w.length > 3 && !["university", "college", "school"].includes(w));
    if (!uniWords.some((w) => lower.includes(w)) && !lower.includes(p.city.toLowerCase()) && n < 60) follow.push(`What specifically about ${p.university} attracted you, compared with the others you considered?`);
  }
  if (/\b(i )?(don'?t|do not) know\b|\bnot sure\b|\bno idea\b|\bcan'?t remember\b/i.test(text) && n < 40) {
    flags.push({ severity: "medium", text: `Uncertain answer on ${GB.CATEGORY_LABEL[ex.category].toLowerCase()}.` });
  }

  // Cross-answer consistency: two different first-year fees stated in different answers.
  if (tuition) {
    const priorFees = prior.flatMap((e) => (e.category === "finances" ? amountsIn(e.answer).filter((a) => a >= 3000) : []));
    const nowFees = ex.category === "finances" ? amounts.filter((a) => a >= 3000 && near(a, tuition, 0.35)) : [];
    if (priorFees.length && nowFees.length && !priorFees.some((a) => nowFees.some((b) => near(a, b, 0.03)))) {
      flags.push({ severity: "medium", text: `Gave different fee figures in different answers (${formatMoney(priorFees[0]! * 100)} and ${formatMoney(nowFees[0]! * 100)}).` });
    }
  }

  if (!follow.length && n < 15) follow.push("Could you expand on that a little? A specific example would help.");
  return { flags, follow_up: follow[0] ?? null };
}

/* ---------------- delivery metrics ---------------- */
const FILLERS = /\b(um+|uh+|erm+|er|hmm+|like|basically|actually|you know|i mean|sort of|kind of)\b/gi;
export function deliveryMetrics(exchanges: Exchange[], mode: "voice" | "text", leftWindow = 0): DeliveryMetrics {
  const answered = exchanges.filter((e) => e.answer.trim());
  const totalWords = answered.reduce((a, e) => a + words(e.answer), 0);
  const totalMs = answered.reduce((a, e) => a + e.answer_ms, 0);
  const fillers = answered.reduce((a, e) => a + (e.answer.match(FILLERS)?.length ?? 0), 0);
  return {
    answered: answered.length,
    total: exchanges.length,
    avg_words: Math.round(totalWords / Math.max(1, answered.length)),
    words_per_minute: mode === "voice" && totalMs > 5000 ? Math.round(totalWords / (totalMs / 60000)) : null,
    filler_per_100: Math.round((fillers / Math.max(1, totalWords)) * 1000) / 10,
    timed_out: exchanges.filter((e) => e.timed_out).length,
    very_short: answered.filter((e) => words(e.answer) < 15).length,
    avg_answer_seconds: Math.round(totalMs / Math.max(1, answered.length) / 1000),
    left_window: leftWindow,
  };
}

/* ---------------- verdict ---------------- */
export function overallFrom(criteria: CriterionScore[]) {
  return Math.round(criteria.reduce((a, c) => a + c.score * c.weight, 0));
}
/** Any high-severity red flag caps readiness at "borderline": real assessors treat these as fail reasons. */
export function scoreToReadiness(overall: number, flags: RedFlag[], answered: number, total: number): Readiness {
  const high = flags.filter((f) => f.severity === "high").length;
  if (answered < Math.ceil(total * 0.6)) return "not_ready";
  if (high >= 2 || overall < 55) return "not_ready";
  if (high === 1 || overall < 75) return "borderline";
  return "ready";
}
export const READINESS_COPY: Record<Readiness, { label: string; sub: string; tone: "success" | "warning" | "danger" }> = {
  ready: { label: "Interview-ready", sub: "You answered like a well-prepared, genuine student. Keep practising to stay consistent.", tone: "success" },
  borderline: { label: "Borderline", sub: "Some answers would worry an assessor. In a real interview this is where a resit or extra checks happen.", tone: "warning" },
  not_ready: { label: "Not ready yet", sub: "Several answers would raise concerns about your plans or finances. Work through the fixes below and try again.", tone: "danger" },
};

/* ---------------- offline engine ---------------- */
export function localFollowUp(p: ApplicationProfile, ex: Exchange, prior: Exchange[], followUpsUsed: number, max: number) {
  const s = analyseAnswer(p, ex, prior);
  const canFollow = !ex.is_follow_up && followUpsUsed < max;
  return { flags: s.flags, follow_up: canFollow && s.follow_up ? guardrail(s.follow_up) : null };
}

function modelAnswer(c: Category, p: ApplicationProfile): string {
  const fee = formatMoney(p.tuition_minor, p.currency);
  const m1 = p.modules[0], m2 = p.modules[1];
  const mods = m1 ? `${m1}${m2 ? ` and ${m2}` : ""}` : "[name two real modules from the course page]";
  const goal = p.career_goal || "[a specific job title]";
  switch (c) {
    case "intro": return `My name is ${p.full_name || "[name]"} and I'm from ${p.home_city || "[city]"}, ${p.home_country || "[country]"}. I completed my ${p.previous_qualification || "[qualification]"} at ${p.previous_institution || "[institution]"}${p.previous_grade ? ` with ${p.previous_grade}` : ""}. ${p.work_experience ? `Since then I've been ${p.work_experience.charAt(0).toLowerCase() + p.work_experience.slice(1)}. ` : ""}I've been offered a place on ${p.course} at ${p.university}, starting in ${p.intake || "[intake]"}.`;
    case "why_uk": return `The UK offers this course with a strong practical focus${p.level === "postgraduate" ? " in one year, which saves time and cost compared with a two-year master's in other countries" : ""}. UK degrees are well recognised by employers in ${p.home_country || "my country"}, and the teaching style, with projects and independent research, is what I need for my goal of becoming ${goal}. Similar courses at home don't cover ${mods}.`;
    case "why_university": return `I compared ${p.other_universities || "[two other universities]"} with ${p.university}. I chose ${p.university} because the course includes ${mods}, which match my background and goal, and ${p.city ? `${p.city} is a good place for students with lower living costs than London` : "the location suits me"}. ${p.tuition_minor ? `The tuition of ${fee} also fitted my family's budget.` : ""}`;
    case "why_course": return `In my ${p.previous_qualification || "previous studies"} I enjoyed [a specific subject], and I want to become ${goal}. ${p.course} builds on that directly: modules like ${mods} give me the skills that employers in ${p.home_country || "my country"} ask for.`;
    case "course_content": return `The course runs for ${p.course_length || "[length]"} from ${p.intake || "[intake]"}. Modules I'll study include ${mods}. I'm most interested in ${m1 || "[module]"} because [link to your background or goal]. Assessment is through coursework, exams and a final project or dissertation.`;
    case "academic_background": return `I studied ${p.previous_qualification || "[qualification]"} at ${p.previous_institution || "[institution]"}${p.completed_year ? `, finishing in ${p.completed_year}` : ""}, with ${p.previous_grade || "[grade]"}. The most relevant subjects were [two subjects], which prepare me for ${mods}.`;
    case "study_gap": return p.gap_explanation ? `Since finishing my studies I have been ${p.gap_explanation.charAt(0).toLowerCase() + p.gap_explanation.slice(1)}. That experience showed me I need ${p.course} to progress towards becoming ${goal}.` : `Since finishing my studies I've been [job or activity, with dates]. It gave me [skill], and showed me why I need this course.`;
    case "work_experience": return `${p.work_experience || "[Your role, employer and dates]"}. It is directly related because [specific link to modules such as ${mods}].`;
    case "career_plans": return `After graduating I plan to return to ${p.home_country || "my country"} and work as ${goal}. Companies like [two real employers] hire for this role, and a starting salary is around [figure in local currency]. In the longer term I want to [goal].`;
    case "finances": return `My first-year tuition is ${fee}.${p.deposit_paid_minor ? ` I've already paid a deposit of ${formatMoney(p.deposit_paid_minor, p.currency)}, so the balance is ${formatMoney((p.tuition_minor ?? 0) - p.deposit_paid_minor, p.currency)}.` : ""}${p.scholarship_minor ? ` I also have a ${formatMoney(p.scholarship_minor, p.currency)} scholarship.` : ""} The rest, plus living costs, will be paid by my ${p.sponsor_relation || "sponsor"}${p.sponsor_occupation ? `, who works as ${p.sponsor_occupation}` : ""}. The funds have been in the account for more than 28 days.`;
    case "sponsor": return `My ${p.sponsor_relation || "sponsor"} is sponsoring me. ${p.sponsor_occupation ? `They work as ${p.sponsor_occupation}` : "They work as [occupation]"} and earn about [annual income]. The money for my studies has been saved in [bank] and held for more than 28 days, as the visa rules require.`;
    case "living_costs": return `For the visa I need to show £${maintenancePerMonth(p).toLocaleString("en-GB")} a month for nine months. I expect to spend about [rent] on rent and around £[figure] a month on food, transport and phone in ${p.city || "the city"}. I worked this out from the university's cost-of-living page.`;
    case "accommodation": return `${p.accommodation_plan || "I plan to live in [named halls or area]"}. It costs about £[weekly rent] a week, it's [distance] from campus, and I'll travel by [bus/walking].`;
    case "ties_home": return `My parents and [siblings] live in ${p.home_city || "my city"}, and [property / family business / job offer] is waiting for me. My career plan as ${goal} is in ${p.home_country || "my country"}, so I intend to return after my studies.`;
    case "immigration_history": return p.previous_refusals ? `Yes, I was refused in [year] because [reason in the letter]. Since then I have [what changed]. I've declared it honestly in this application.` : `No, I have never been refused a visa. ${p.family_in_uk ? "I have [relative] in the UK, who lives in [city]." : "I don't have family in the UK."}`;
    case "visa_rules": return `On a Student visa at degree level I can work up to 20 hours a week during term time and full time in official vacations. I can't be self-employed or claim public funds. My studies come first, and my funding doesn't depend on working.`;
    case "english": return `I took ${p.english_test || "[test and score]"}. I prepared by [method], and I'll keep improving through the university's academic English support.`;
    case "dependants": return p.level === "postgraduate" ? `No. My course is a taught master's, so family members can't come with me as dependants, and I'll be studying on my own.` : `No, I'll be studying on my own.`;
  }
}

export function localEvaluate(config: SessionConfig, exchanges: Exchange[], leftWindow = 0): InterviewReport {
  const p = config.profile;
  const t = interviewType(config.type);
  const flags: RedFlag[] = [];
  exchanges.forEach((e, i) => analyseAnswer(p, e, exchanges.slice(0, i)).flags.forEach((f) => flags.push({ ...f, exchange_index: e.index })));
  const dedup = flags.filter((f, i) => flags.findIndex((g) => g.text === f.text) === i);
  const all = exchanges.map((e) => e.answer.toLowerCase()).join(" ");
  const d = deliveryMetrics(exchanges, config.answer_mode, leftWindow);
  const clamp = (n: number) => Math.max(10, Math.min(95, Math.round(n)));
  const hits = (re: RegExp) => (all.match(re) ?? []).length;
  const moduleHits = p.modules.filter((m) => m.toLowerCase().split(/[\s,&-]+/).some((w) => w.length > 4 && all.includes(w))).length;
  const has = (kw: string) => !!kw && all.includes(kw.toLowerCase());
  const tuitionRight = !!p.tuition_minor && exchanges.some((e) => amountsIn(e.answer).some((a) => near(a * 100, p.tuition_minor!)));
  const highOf = (re: RegExp) => dedup.filter((f) => f.severity === "high" && re.test(f.text)).length;
  const medOf = (re: RegExp) => dedup.filter((f) => f.severity === "medium" && re.test(f.text)).length;

  const score: Record<CriterionKey, number> = {
    knowledge: clamp(40 + Math.min(30, moduleHits * 10) + (has(p.city) ? 8 : 0) + (has(p.university.split(" ").find((w) => w.length > 4 && !/university/i.test(w)) ?? "") ? 8 : 0) + (has(p.course_length) ? 5 : 0) - medOf(/module|course content/) * 15),
    rationale: clamp(38 + Math.min(4, hits(/\b(because|so that|in order to|which will|this will|that's why)\b/g)) * 6 + (hits(/\b(career|job|role|engineer|analyst|manager|developer|company|employer|industry)\b/g) ? 14 : 0) + Math.min(12, d.avg_words / 5) - medOf(/agent/) * 12),
    financial: clamp(35 + (tuitionRight ? 28 : 0) + (hits(/\b(living|rent|per month|a month|monthly)\b/g) ? 10 : 0) + (hits(/\b(saving|savings|bank|statement|28 days|deposit|loan sanction)\b/g) ? 12 : 0) - highOf(/fee|Funding/) * 15 - medOf(/budget|fee figures/) * 10),
    consistency: clamp(92 - highOf(/Funding story|application says/) * 22 - medOf(/different fee/) * 15),
    intent: clamp(72 + (hits(/\b(return|come back|go back|back home|family business|job offer)\b/g) ? 14 : 0) - highOf(/settle|work, not study|20 hours|dependants/) * 25),
    communication: clamp(82 - d.filler_per_100 * 3 - d.very_short * 6 - d.timed_out * 5 + (d.avg_words > 45 ? 6 : 0) - (d.answered < exchanges.length ? 10 : 0)),
  };
  const comments: Record<CriterionKey, string> = {
    knowledge: moduleHits ? `You named ${moduleHits} module${moduleHits > 1 ? "s" : ""} from the course. Add the course length, start date and how it's assessed.` : "You didn't name specific modules. Assessors expect you to know the course structure in detail.",
    rationale: "Connect your past studies, this course and one specific job title into a single clear story.",
    financial: tuitionRight ? "You gave the correct tuition figure. Also know your balance, sponsor's income and monthly living costs." : `State your exact tuition (${formatMoney(p.tuition_minor, p.currency)}), what you've paid, and who covers the rest.`,
    consistency: score.consistency >= 80 ? "Your answers matched your application." : "Some answers contradicted your application or each other. This is the most common reason for a fail.",
    intent: score.intent >= 75 ? "Your plans after study sound clear and credible." : "Some answers suggested goals other than study. Be clear that you'll study, then return to a specific plan at home.",
    communication: d.filler_per_100 > 4 ? "Cut filler words (um, like, basically) and lead with the direct answer." : d.very_short ? "Several answers were too short. Aim for 4–6 sentences with one specific detail." : "Clear and well-paced. Keep leading with the direct answer.",
  };
  const criteria = RUBRIC.map((r) => ({ key: r.key, label: r.label, weight: r.weight, score: score[r.key], comment: comments[r.key] }));
  const overall = overallFrom(criteria);
  const per_question: QuestionFeedback[] = exchanges.map((e) => {
    const f = dedup.filter((x) => x.exchange_index === e.index);
    const n = words(e.answer);
    const s = clamp(!e.answer.trim() ? 10 : 50 + Math.min(25, n / 3) - f.filter((x) => x.severity === "high").length * 30 - f.filter((x) => x.severity === "medium").length * 15 + (n < 15 ? -20 : 0));
    return {
      exchange_index: e.index, score: s, verdict: s >= 72 ? "strong" : s >= 50 ? "adequate" : "weak",
      feedback: f.length ? f.map((x) => x.text).join(" ") : n < 15 ? "Too brief. Give a direct answer, then one specific detail or example." : "Relevant answer. Make it stronger with a concrete fact from your application or the course page.",
      better_answer: modelAnswer(e.category, p),
    };
  });
  const readiness = scoreToReadiness(overall, dedup, d.answered, exchanges.length);
  const weakest = [...criteria].sort((a, b) => a.score - b.score);
  return {
    session_id: config.id, readiness, overall,
    summary: guardrail(`${GB.firstName(p)}, you answered ${d.answered} of ${exchanges.length} questions in this ${t.name}. ${dedup.filter((f) => f.severity === "high").length ? `${dedup.filter((f) => f.severity === "high").length} answer(s) contained a serious red flag that a real assessor would likely probe or count against you.` : "No serious red flags were found."} Your weakest area was ${weakest[0]!.label.toLowerCase()}.`),
    criteria, red_flags: dedup,
    strengths: criteria.filter((c) => c.score >= 72).map((c) => `${c.label}: ${STRENGTH[c.key]}`),
    improvements: criteria.filter((c) => c.score < 72).map((c) => `${c.label}: ${c.comment}`),
    per_question, delivery: d,
    prep_plan: buildPrepPlan(p, weakest.slice(0, 3).map((c) => c.key), dedup),
    engine: "local", model: null, created_at: new Date().toISOString(),
  };
}

const STRENGTH: Record<CriterionKey, string> = {
  knowledge: "you showed good knowledge of your course and university.",
  rationale: "your reasons for this course and your career plan hang together.",
  financial: "you were clear and accurate about your costs and funding.",
  consistency: "your answers matched your application and each other.",
  intent: "your plans after study came across as credible.",
  communication: "your answers were clear and easy to follow.",
};

export function buildPrepPlan(p: ApplicationProfile, weak: CriterionKey[], flags: RedFlag[]) {
  const plan: string[] = [];
  if (weak.includes("knowledge")) plan.push(`Open the ${p.course} page on the ${p.university} website and write down 4 core modules, the course length, start date and how it's assessed.`);
  if (weak.includes("financial") || flags.some((f) => /fee|Funding/.test(f.text))) plan.push(`Memorise your numbers: tuition ${formatMoney(p.tuition_minor, p.currency)}, deposit paid ${formatMoney(p.deposit_paid_minor, p.currency)}, balance, monthly living costs and your sponsor's job and income.`);
  if (weak.includes("rationale")) plan.push(`Write a 3-sentence story: what you studied → why ${p.course} is the next step → the exact job you want in ${p.home_country || "your country"} (name 2 employers).`);
  if (weak.includes("intent") || flags.some((f) => /settle|work, not study/.test(f.text))) plan.push(`Prepare a clear answer on returning home: family, job prospects and why the qualification is worth more in ${p.home_country || "your country"}.`);
  if (weak.includes("consistency")) plan.push("Re-read your application form and bank documents before the interview. Every figure and name you say must match them.");
  if (weak.includes("communication")) plan.push("Practise answering out loud in 60–90 seconds: direct answer first, then one specific detail. Record yourself and count filler words.");
  plan.push("Retake this mock interview. Questions are drawn in a different order each time, just like the real platforms.");
  return plan;
}
