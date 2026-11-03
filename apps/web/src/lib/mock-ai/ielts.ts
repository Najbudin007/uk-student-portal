/**
 * Mock IELTS evaluation agent (07 §2). Real version: LLM rubric x2 at temperature 0, third run on > 0.5 disagreement.
 * Here: transparent text heuristics so any essay a tester types gets plausible, varied, criterion-level feedback.
 * Every result is labelled "Estimated band, not an official IELTS score".
 */
import { jitter, sleep } from "./client";

export const WRITING_TASK_2 = {
  id: "w2-universities-employment",
  task_type: "writing_task_2" as const,
  minutes: 40, min_words: 250,
  prompt: "Some people believe that universities should focus on providing academic knowledge, while others think they should prepare students for employment. Discuss both views and give your own opinion.",
};

export const SAMPLE_ESSAY = `Nowadays, many peoples think that universities should only give academic knowledge, while other people believe they must prepare student for jobs. In my opinion I think both views has some merit.

On the one hand, academic knowledge is very important. Universities is a place where students learn theory and do researchs. For example, a student of physics need to understand the basic laws before he can apply them. If universities only focus on job skills, the knowledges of society will not grow.

On the other hand, most students go to university because they want a good job. Employers complain that graduates dont have practical skills like teamwork and communication. Therefore universities should include internships and projects with companies. This will make graduates more better prepared.

In conclusion, i believe universities should do both. They should teach academic knowledge but also give students practical experience so they can get a job after graduation.`;

type Criterion = "task_response" | "coherence_cohesion" | "lexical_resource" | "grammar";
export const CRITERION_LABEL: Record<Criterion, string> = {
  task_response: "Task Response", coherence_cohesion: "Coherence & Cohesion", lexical_resource: "Lexical Resource", grammar: "Grammatical Range & Accuracy",
};

const ERRORS: { re: RegExp; type: Criterion; comment: string; fix: string | ((m: string) => string) }[] = [
  { re: /\bpeoples\b/gi, type: "grammar", comment: "“People” is already plural.", fix: "people" },
  { re: /\bknowledges\b/gi, type: "grammar", comment: "“Knowledge” is uncountable.", fix: "knowledge" },
  { re: /\bresearchs\b/gi, type: "grammar", comment: "“Research” is uncountable here.", fix: "research" },
  { re: /\binformations\b/gi, type: "grammar", comment: "“Information” is uncountable.", fix: "information" },
  { re: /\badvices\b/gi, type: "grammar", comment: "“Advice” is uncountable.", fix: "advice" },
  { re: /\bmore better\b/gi, type: "grammar", comment: "Don't combine “more” with a comparative.", fix: "better" },
  { re: /\bdont\b/gi, type: "grammar", comment: "Missing apostrophe — and contractions are informal in IELTS essays.", fix: "do not" },
  { re: /\bUniversities is\b/g, type: "grammar", comment: "Subject–verb agreement: plural subject needs “are”.", fix: "Universities are" },
  { re: /\bviews has\b/gi, type: "grammar", comment: "Subject–verb agreement: “views have”.", fix: "views have" },
  { re: /\bstudent need\b/gi, type: "grammar", comment: "Subject–verb agreement: “a student needs”.", fix: "student needs" },
  { re: /\bprepare student\b/gi, type: "grammar", comment: "Use the plural or an article: “prepare students”.", fix: "prepare students" },
  { re: /\bIn my opinion I think\b/gi, type: "lexical_resource", comment: "Redundant — choose one: “In my opinion” or “I think”.", fix: "In my opinion," },
  { re: /\ba lot of\b/gi, type: "lexical_resource", comment: "Informal. Try “a great deal of” or “many”.", fix: "a great deal of" },
  { re: /\bvery important\b/gi, type: "lexical_resource", comment: "Overused. Try “essential” or “vital”.", fix: "essential" },
  { re: /\bgood job\b/gi, type: "lexical_resource", comment: "Vague. Try “well-paid, skilled employment”.", fix: "skilled, well-paid job" },
  { re: /(^|[.!?]\s+|\n)i\b/g, type: "grammar", comment: "Capitalise “I”.", fix: (m) => m.replace(/i$/, "I") },
  { re: /\bTherefore universities\b/g, type: "grammar", comment: "Add a comma after “Therefore”.", fix: "Therefore, universities" },
];
const LINKERS = ["however", "moreover", "furthermore", "therefore", "in addition", "on the other hand", "on the one hand", "for example", "for instance", "in conclusion", "as a result", "consequently", "whereas", "although", "nevertheless", "firstly", "secondly", "finally", "to sum up"];
const ADVANCED = ["essential", "consequently", "employability", "vocational", "theoretical", "practical", "graduates", "curriculum", "internships", "prospects", "invaluable", "crucial", "significant", "furthermore", "nevertheless", "perspective", "approach", "foundation", "workforce", "competitive"];

export interface Highlight { start: number; end: number; text: string; type: Criterion; comment: string; suggestion: string }
export interface WritingResult {
  overall: number; criteria: { key: Criterion; label: string; band: number; comment: string }[];
  word_count: number; penalty_note: string | null; highlights: Highlight[]; improved: string;
  strengths: string[]; improvements: string[]; confidence: "high" | "medium"; runs: number;
  next_drill: { label: string; href: string };
}

const half = (n: number) => Math.max(3, Math.min(9, Math.round(n * 2) / 2));
/** IELTS overall rounding: .25 → .5, .75 → next whole band. */
export const ieltsRound = (n: number) => { const f = Math.floor(n); const r = n - f; return r < 0.25 ? f : r < 0.75 ? f + 0.5 : f + 1; };

export async function evaluateWriting(text: string): Promise<WritingResult> {
  await sleep(jitter(1800));
  const words = text.trim().split(/\s+/).filter(Boolean);
  const wc = words.length;
  const lower = text.toLowerCase();
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  const avgLen = wc / Math.max(1, sentences.length);
  const lens = sentences.map((s) => s.split(/\s+/).length);
  const variety = Math.sqrt(lens.reduce((a, l) => a + (l - avgLen) ** 2, 0) / Math.max(1, lens.length));
  const linkers = LINKERS.filter((l) => lower.includes(l)).length;
  const unique = new Set(words.map((w) => w.toLowerCase().replace(/[^a-z']/g, ""))).size / Math.max(1, wc);
  const adv = ADVANCED.filter((w) => lower.includes(w)).length;
  const hasOpinion = /\b(in my opinion|i believe|i think|in my view|i would argue)\b/i.test(text);
  const hasBoth = /\bon the one hand\b|\bsome people\b|\bothers?\b/i.test(text) && /\bon the other hand\b|\bhowever\b|\bwhereas\b/i.test(text);
  const hasConclusion = /\b(in conclusion|to sum up|overall|to conclude)\b/i.test(text);

  const highlights: Highlight[] = [];
  for (const e of ERRORS) {
    for (const m of text.matchAll(e.re)) {
      const start = m.index! + (m[1]?.length ?? 0);
      const t = m[0].slice(m[1]?.length ?? 0);
      highlights.push({ start, end: start + t.length, text: t, type: e.type, comment: e.comment, suggestion: typeof e.fix === "string" ? e.fix : e.fix(m[0]).slice(m[1]?.length ?? 0) });
    }
  }
  highlights.sort((a, b) => a.start - b.start);
  const gErr = highlights.filter((h) => h.type === "grammar").length;
  const lErr = highlights.filter((h) => h.type === "lexical_resource").length;
  const errRate = (gErr / Math.max(1, wc)) * 100;

  let tr = 5 + (hasOpinion ? 0.5 : 0) + (hasBoth ? 1 : 0) + (hasConclusion ? 0.5 : 0) + (wc >= 280 ? 0.5 : 0);
  let cc = 4.5 + Math.min(2, linkers * 0.35) + (paragraphs >= 4 ? 1 : paragraphs >= 3 ? 0.5 : 0) + (variety > 4 ? 0.5 : 0);
  let lr = 4.5 + Math.min(2, adv * 0.35) + (unique > 0.55 ? 1 : unique > 0.45 ? 0.5 : 0) - Math.min(1, lErr * 0.25);
  let gr = 7.5 - Math.min(3, errRate * 0.9) + (avgLen > 16 ? 0.5 : 0) - (avgLen < 9 ? 0.5 : 0);
  let penalty: string | null = null;
  if (wc < 250) { tr -= wc < 150 ? 2 : 1; penalty = `Your essay has ${wc} words. Task 2 needs at least 250, so Task Response is capped.`; }
  if (wc < 60) { tr = cc = lr = gr = 3; }
  const criteria = [
    { key: "task_response" as const, band: half(tr), comment: hasBoth ? (hasOpinion ? "You discuss both views and give a clear opinion. Develop each main idea with a more specific example." : "Both views are covered, but your own opinion needs to be stated clearly and repeated in the conclusion.") : "Make sure you discuss both views, not only one side." },
    { key: "coherence_cohesion" as const, band: half(cc), comment: paragraphs >= 4 ? `Clear paragraphing. You used ${linkers} linking phrases — vary them more and avoid starting every paragraph the same way.` : "Use four paragraphs: introduction, view one, view two, conclusion." },
    { key: "lexical_resource" as const, band: half(lr), comment: adv >= 4 ? "Good range of topic vocabulary. Replace a few general words with more precise ones." : "Vocabulary is mostly general. Add topic words like “employability”, “vocational”, “theoretical foundation”." },
    { key: "grammar" as const, band: half(gr), comment: gErr ? `${gErr} grammar error${gErr > 1 ? "s" : ""} found, mostly subject–verb agreement and uncountable nouns. Errors are noticeable but don't block meaning.` : "Few or no errors detected. Add more complex sentences (relative clauses, conditionals)." },
  ].map((c) => ({ ...c, label: CRITERION_LABEL[c.key] }));

  // Simulate the second independent run; disagreement > 0.5 would trigger a third run.
  const second = criteria.map((c) => c.band + (Math.random() < 0.3 ? 0.5 : 0));
  const disagree = second.some((b, i) => Math.abs(b - criteria[i]!.band) > 0.5);
  const overall = ieltsRound(criteria.reduce((a, c) => a + c.band, 0) / 4);

  let improved = text;
  for (const h of [...highlights].reverse()) improved = improved.slice(0, h.start) + h.suggestion + improved.slice(h.end);

  const weakest = [...criteria].sort((a, b) => a.band - b.band)[0]!;
  return {
    overall, criteria, word_count: wc, penalty_note: penalty, highlights, improved,
    strengths: [hasBoth && "You address both sides of the question.", paragraphs >= 4 && "Clear four-paragraph structure.", linkers >= 4 && "Good use of linking phrases.", adv >= 4 && "Some strong topic vocabulary."].filter(Boolean) as string[],
    improvements: criteria.filter((c) => c.band < overall + 0.5).map((c) => c.comment).slice(0, 3),
    confidence: disagree ? "medium" : "high", runs: disagree ? 3 : 2,
    next_drill: { label: `Drill: ${weakest.label}`, href: `/prep/ielts?skill=writing&focus=${weakest.key}` },
  };
}

/* ---------- hub data ---------- */
export const IELTS_PROGRESS = {
  skills: [
    { skill: "listening", estimate: 7.0, history: [6.0, 6.5, 6.5, 7.0] },
    { skill: "reading", estimate: 6.5, history: [6.0, 6.0, 6.5, 6.5] },
    { skill: "writing", estimate: 6.0, history: [5.0, 5.5, 5.5, 6.0] },
    { skill: "speaking", estimate: 6.5, history: [5.5, 6.0, 6.5, 6.5] },
  ] as const,
};

export const IELTS_DRILLS = [
  { id: "w2-universities-employment", skill: "writing", title: "Writing Task 2: Discuss both views", minutes: 40, href: "/prep/ielts/writing", ready: true },
  { id: "r-tfng-urban-farming", skill: "reading", title: "Reading: True / False / Not Given", minutes: 10, href: "/prep/ielts/reading", ready: true },
  { id: "s-part2-teacher", skill: "speaking", title: "Speaking Part 2: Describe a teacher", minutes: 4, href: "/prep/ielts/speaking", ready: true },
  { id: "w1-bar-chart", skill: "writing", title: "Writing Task 1: Bar chart", minutes: 20, href: "#", ready: false },
  { id: "l-section3", skill: "listening", title: "Listening Part 3: Academic discussion", minutes: 10, href: "#", ready: false },
  { id: "full-mock-1", skill: "all", title: "Full mock test 1 (timed)", minutes: 165, href: "#", ready: false },
] as const;

export const READING_DRILL = {
  title: "Urban farming",
  passage: `Urban farming — growing food inside cities — has expanded rapidly over the last two decades. In London alone, there are now more than 2,000 community growing spaces, ranging from rooftop gardens to converted car parks. Supporters argue that urban farms reduce the distance food travels, which lowers transport emissions, and that they give city residents, especially children, a better understanding of where food comes from.

Critics point out that urban farms produce only a tiny fraction of a city's food. Land in cities is expensive, and most urban growing spaces depend on volunteers and charitable funding rather than sales. A 2019 survey found that fewer than one in ten urban farms in the UK covered their costs from selling produce.

Nevertheless, several cities have begun to include urban agriculture in their planning policies. Some require new housing developments to set aside space for residents to grow food, while others offer reduced business rates to commercial vertical farms.`,
  questions: [
    { id: 1, text: "London has more than 2,000 community growing spaces.", answer: "TRUE", why: "Paragraph 1: “In London alone, there are now more than 2,000 community growing spaces.”" },
    { id: 2, text: "Urban farms produce most of the food eaten in large cities.", answer: "FALSE", why: "Paragraph 2: they produce “only a tiny fraction of a city's food.”" },
    { id: 3, text: "Children who visit urban farms eat more vegetables.", answer: "NOT GIVEN", why: "The passage says children understand where food comes from, but says nothing about how much they eat." },
    { id: 4, text: "Most UK urban farms cover their costs by selling produce.", answer: "FALSE", why: "Fewer than one in ten covered their costs from sales." },
    { id: 5, text: "Some cities give tax reductions to commercial vertical farms.", answer: "TRUE", why: "“others offer reduced business rates to commercial vertical farms.”" },
  ],
};

export const SPEAKING_PART2 = {
  cue: "Describe a teacher who has influenced you.",
  bullets: ["who this teacher was", "what subject they taught", "what they were like", "and explain why they influenced you"],
  prep_seconds: 60, speak_seconds: 120,
  transcript: "The teacher I want to talk about is Mr Thapa, he was my maths teacher in grade eleven and twelve in Kathmandu. Um, he was very strict but also very, like, kind. He always gave us extra problems and he stayed after class to help students who were struggling. I think he influenced me because before him I was not confident in maths, but he showed me that, um, if you practise every day you can improve. Actually that's why I chose computer science for my bachelor degree. So yeah, he is the reason I like problem solving.",
  result: {
    overall: 6.0,
    criteria: [
      { key: "fluency", label: "Fluency & Coherence", band: 6.0, comment: "You kept talking with some hesitation (“um”, “like”). Use linking phrases like “What I remember most is…” instead of fillers." },
      { key: "lexical", label: "Lexical Resource", band: 6.0, comment: "Clear but simple vocabulary. Try “demanding but supportive”, “boosted my confidence”." },
      { key: "grammar", label: "Grammatical Range & Accuracy", band: 6.0, comment: "Mostly accurate. Comma splice in the first sentence; try a relative clause: “Mr Thapa, who taught me maths…”." },
      { key: "pronunciation", label: "Pronunciation", band: 6.5, comment: "Generally clear. Word stress on “in-FLU-enced” was slightly off." },
    ],
    metrics: { words_per_minute: 118, filler_ratio: 0.05, longest_pause_s: 2.4, duration_s: 52 },
    note: "You stopped after 52 seconds. Aim to speak for the full 2 minutes — add a specific story about one lesson.",
  },
};
