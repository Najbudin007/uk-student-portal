/**
 * Deterministic mock dataset (fixed seed). Fictional universities only — mirrors the `local` seeder plan
 * in docs/spec/09 §6.2, including the exact `manchester_msc_cs` fixture so the canonical search works.
 * "Today" for the prototype is 2026-11-04.
 */
import type {
  AcademicRequirement, AccommodationOption, Course, DegreeLevel, EnglishRequirement, Fee, Intake,
  Module, OtherRequirement, Provenance, Scholarship, Skill, University, UniversityType, VerificationStatus,
} from "./types";

export const TODAY = "2026-11-04";
const STALE_BEFORE = "2026-05-08"; // destination_settings.staleness_days = 180

/* ---------- seeded PRNG ---------- */
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261104);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
const chance = (p: number) => rand() < p;
const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
const round = (n: number, step: number) => Math.round(n / step) * step;

const shuffle = <T,>(xs: readonly T[]): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
};

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** ULID-shaped id derived from a stable key, so ids survive dataset edits (and match on server and client). */
function ulidFor(key: string) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  let out = "01J";
  for (let round = 0; out.length < 26; round++) {
    for (let i = 0; i < key.length; i++) { h1 = Math.imul(h1 ^ key.charCodeAt(i), 16777619); h2 = Math.imul(h2 ^ (key.charCodeAt(i) + round), 2246822519); }
    out += CROCKFORD[(h1 >>> 0) % 32]! + CROCKFORD[(h2 >>> 0) % 32]!;
  }
  return out.slice(0, 26);
}
let seq = 0;
const ulid = (key?: string) => ulidFor(key ?? `anon-${seq++}`);
export const slugify = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

function isoDate(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function randomVerifiedAt(status: VerificationStatus) {
  if (status === "stale") return `${isoDate(2026, between(1, 4), between(1, 28))}T09:00:00Z`;
  return `${isoDate(2026, between(6, 10), between(1, 28))}T09:00:00Z`;
}
function randomStatus(): VerificationStatus {
  const r = rand();
  if (r < 0.8) return "verified";
  if (r < 0.9) return "stale";
  if (r < 0.95) return "disputed";
  return "unverified";
}
function prov(url: string, academic_year: string, status: VerificationStatus = randomStatus(), extra: Partial<Provenance> = {}): Provenance {
  const verified_at = randomVerifiedAt(status);
  const finalStatus: VerificationStatus = status === "verified" && verified_at < STALE_BEFORE ? "stale" : status;
  return { source_url: url, academic_year, verified_at, status: finalStatus, ...extra };
}
const verified = (url: string, ay: string, at = "2026-10-12T09:00:00Z"): Provenance => ({ source_url: url, academic_year: ay, verified_at: at, status: "verified" });

/* ---------- reference data ---------- */
export const REGIONS = [
  { slug: "london", label: "London", nation: "England" },
  { slug: "north-west-england", label: "North West England", nation: "England" },
  { slug: "west-midlands", label: "West Midlands", nation: "England" },
  { slug: "yorkshire-and-the-humber", label: "Yorkshire and the Humber", nation: "England" },
  { slug: "east-midlands", label: "East Midlands", nation: "England" },
  { slug: "south-west-england", label: "South West England", nation: "England" },
  { slug: "north-east-england", label: "North East England", nation: "England" },
  { slug: "scotland", label: "Scotland", nation: "Scotland" },
  { slug: "wales", label: "Wales", nation: "Wales" },
  { slug: "northern-ireland", label: "Northern Ireland", nation: "Northern Ireland" },
] as const;

export const SUBJECT_GROUPS: { slug: string; name: string; children: { slug: string; name: string }[] }[] = [
  { slug: "computing", name: "Computing", children: [
    { slug: "computer-science", name: "Computer Science" }, { slug: "data-science", name: "Data Science" },
    { slug: "cyber-security", name: "Cyber Security" }, { slug: "artificial-intelligence", name: "Artificial Intelligence" }] },
  { slug: "business", name: "Business & Management", children: [
    { slug: "mba", name: "MBA" }, { slug: "finance", name: "Finance" }, { slug: "marketing", name: "Marketing" },
    { slug: "international-business", name: "International Business" }, { slug: "business-management", name: "Business Management" }] },
  { slug: "engineering", name: "Engineering", children: [
    { slug: "civil-engineering", name: "Civil Engineering" }, { slug: "mechanical-engineering", name: "Mechanical Engineering" },
    { slug: "electrical-engineering", name: "Electrical Engineering" }] },
  { slug: "health", name: "Health", children: [
    { slug: "public-health", name: "Public Health" }, { slug: "nursing", name: "Nursing" }] },
  { slug: "law", name: "Law", children: [{ slug: "international-law", name: "International Law" }] },
];

function subj(slug: string) {
  for (const g of SUBJECT_GROUPS) for (const c of g.children) if (c.slug === slug) return { slug: c.slug, name: c.name, parent: g.slug };
  throw new Error(`unknown subject ${slug}`);
}

export const DEGREE_LEVEL_LABEL: Record<DegreeLevel, string> = {
  foundation: "Foundation", undergraduate: "Undergraduate", integrated_masters: "Integrated master's",
  postgraduate_taught: "Postgraduate taught", postgraduate_research: "Postgraduate research",
  pre_masters: "Pre-master's", diploma: "Diploma", other: "Other",
};

/* ---------- course templates ---------- */
interface Template {
  key: string; title: string; award: string; level: DegreeLevel; subjects: string[]; months: number;
  base: number; ielts: [number, number]; placementChance?: number; modules: string[]; careers: string; workExp?: boolean; interview?: boolean;
}
const T: Template[] = [
  { key: "msc-cs", title: "Computer Science", award: "MSc", level: "postgraduate_taught", subjects: ["computer-science"], months: 12, base: 17500, ielts: [6.5, 6.0], placementChance: 0.3,
    modules: ["Advanced Algorithms", "Software Engineering Practice", "Distributed Systems", "Machine Learning", "Human–Computer Interaction", "Research Methods", "Dissertation"], careers: "Graduates work as software engineers, systems analysts and technical consultants, or continue to PhD study." },
  { key: "msc-ds", title: "Data Science", award: "MSc", level: "postgraduate_taught", subjects: ["data-science"], months: 12, base: 18000, ielts: [6.5, 6.0], placementChance: 0.4,
    modules: ["Statistical Learning", "Machine Learning", "Big Data Technologies", "Data Visualisation", "Data Ethics and Governance", "Python for Data Science", "Dissertation"], careers: "Typical roles include data scientist, data analyst, machine learning engineer and business intelligence analyst." },
  { key: "msc-cyber", title: "Cyber Security", award: "MSc", level: "postgraduate_taught", subjects: ["cyber-security"], months: 12, base: 17800, ielts: [6.5, 6.0], placementChance: 0.3,
    modules: ["Network Security", "Applied Cryptography", "Digital Forensics", "Ethical Hacking", "Security Management", "Dissertation"], careers: "Graduates go on to roles as security analysts, penetration testers and security consultants." },
  { key: "msc-ai", title: "Artificial Intelligence", award: "MSc", level: "postgraduate_taught", subjects: ["artificial-intelligence"], months: 12, base: 19500, ielts: [6.5, 6.0], placementChance: 0.2,
    modules: ["Deep Learning", "Natural Language Processing", "Computer Vision", "Reinforcement Learning", "AI Ethics", "Dissertation"], careers: "Graduates work as AI engineers, research engineers and ML specialists in industry and academia." },
  { key: "mba", title: "Master of Business Administration", award: "MBA", level: "postgraduate_taught", subjects: ["mba"], months: 12, base: 26000, ielts: [6.5, 6.0], workExp: true, interview: true,
    modules: ["Strategic Management", "Leadership and Organisations", "Corporate Finance", "Marketing Strategy", "Operations Management", "Consultancy Project"], careers: "MBA graduates move into senior management, consulting and entrepreneurship." },
  { key: "msc-fin", title: "Finance", award: "MSc", level: "postgraduate_taught", subjects: ["finance"], months: 12, base: 19000, ielts: [6.5, 6.0],
    modules: ["Corporate Finance", "Financial Econometrics", "Investment Analysis", "Derivatives", "Financial Reporting", "Dissertation"], careers: "Roles in investment banking, asset management, corporate finance and financial analysis." },
  { key: "msc-mkt", title: "Marketing", award: "MSc", level: "postgraduate_taught", subjects: ["marketing"], months: 12, base: 17000, ielts: [6.5, 6.0], placementChance: 0.3,
    modules: ["Consumer Behaviour", "Digital Marketing", "Brand Management", "Marketing Analytics", "Global Marketing", "Dissertation"], careers: "Graduates work in brand management, digital marketing, market research and advertising." },
  { key: "msc-ib", title: "International Business", award: "MSc", level: "postgraduate_taught", subjects: ["international-business"], months: 12, base: 16500, ielts: [6.5, 6.0], placementChance: 0.4,
    modules: ["Global Strategy", "Cross-Cultural Management", "International Trade", "Supply Chain Management", "Dissertation"], careers: "Careers in international trade, consulting, multinational management and logistics." },
  { key: "msc-ph", title: "Public Health", award: "MSc", level: "postgraduate_taught", subjects: ["public-health"], months: 12, base: 17200, ielts: [6.5, 6.0],
    modules: ["Epidemiology", "Global Health", "Health Policy", "Biostatistics", "Health Promotion", "Dissertation"], careers: "Graduates work in health agencies, NGOs, research and health policy." },
  { key: "msc-civil", title: "Civil Engineering", award: "MSc", level: "postgraduate_taught", subjects: ["civil-engineering"], months: 12, base: 19800, ielts: [6.5, 6.0],
    modules: ["Advanced Structural Analysis", "Geotechnical Engineering", "Sustainable Infrastructure", "Water Engineering", "Project Management", "Dissertation"], careers: "Graduates work as structural, geotechnical and infrastructure engineers." },
  { key: "msc-mech", title: "Mechanical Engineering", award: "MSc", level: "postgraduate_taught", subjects: ["mechanical-engineering"], months: 12, base: 20500, ielts: [6.5, 6.0],
    modules: ["Advanced Thermodynamics", "Computational Fluid Dynamics", "Advanced Materials", "Robotics", "Dissertation"], careers: "Careers in automotive, aerospace, energy and manufacturing sectors." },
  { key: "llm", title: "International Law", award: "LLM", level: "postgraduate_taught", subjects: ["international-law"], months: 12, base: 18500, ielts: [7.0, 6.5],
    modules: ["Public International Law", "International Human Rights", "International Trade Law", "Legal Research", "Dissertation"], careers: "Graduates pursue careers in international organisations, legal practice and policy." },
  { key: "bsc-cs", title: "Computer Science", award: "BSc (Hons)", level: "undergraduate", subjects: ["computer-science"], months: 36, base: 17000, ielts: [6.0, 5.5], placementChance: 0.5,
    modules: ["Programming Fundamentals", "Data Structures", "Databases", "Operating Systems", "Web Development", "Final Year Project"], careers: "Graduates become software developers, IT consultants and data analysts." },
  { key: "bsc-bm", title: "Business Management", award: "BSc (Hons)", level: "undergraduate", subjects: ["business-management"], months: 36, base: 15500, ielts: [6.0, 5.5], placementChance: 0.5,
    modules: ["Principles of Management", "Accounting for Managers", "Economics", "Marketing", "Strategy", "Dissertation"], careers: "Graduates enter management trainee schemes, consulting, HR and marketing." },
  { key: "bsc-nursing", title: "Nursing (Adult)", award: "BSc (Hons)", level: "undergraduate", subjects: ["nursing"], months: 36, base: 16800, ielts: [7.0, 6.5], interview: true,
    modules: ["Foundations of Nursing Practice", "Anatomy and Physiology", "Clinical Skills", "Evidence-Based Practice", "Clinical Placements"], careers: "Eligible to apply for registration as an adult nurse." },
  { key: "beng-ee", title: "Electrical and Electronic Engineering", award: "BEng (Hons)", level: "undergraduate", subjects: ["electrical-engineering"], months: 36, base: 18200, ielts: [6.0, 5.5], placementChance: 0.5,
    modules: ["Circuit Analysis", "Electronics", "Signals and Systems", "Power Systems", "Embedded Systems", "Individual Project"], careers: "Careers in power, electronics, telecoms and embedded systems engineering." },
  { key: "found-bus", title: "International Foundation Year (Business)", award: "Foundation Certificate", level: "foundation", subjects: ["business-management"], months: 9, base: 12500, ielts: [5.0, 4.5],
    modules: ["Academic English", "Introduction to Business", "Mathematics for Business", "Study Skills"], careers: "Progress to a range of business undergraduate degrees at the university." },
  { key: "found-eng", title: "International Foundation Year (Engineering)", award: "Foundation Certificate", level: "foundation", subjects: ["mechanical-engineering"], months: 9, base: 13200, ielts: [5.0, 4.5],
    modules: ["Academic English", "Mathematics", "Physics", "Engineering Principles"], careers: "Progress to engineering undergraduate degrees at the university." },
  { key: "pre-masters", title: "Pre-Master's Programme (Business and Computing)", award: "Graduate Diploma", level: "pre_masters", subjects: ["business-management", "computer-science"], months: 6, base: 11800, ielts: [5.5, 5.0],
    modules: ["Academic English for Postgraduate Study", "Research Skills", "Subject Modules"], careers: "Progress to selected master's programmes on successful completion." },
];

/* ---------- universities ---------- */
interface UniSeed {
  name: string; short: string; city: string; region: (typeof REGIONS)[number]["slug"]; type: UniversityType;
  lat: number; lng: number; pc: string; tier: number; accommodation: boolean; templates?: string[]; count?: number;
  founded: number; pop: number; intl: number; rank?: number;
}
const U: UniSeed[] = [
  // Manchester fixture universities (A–F). Their CS MSc courses are hand-defined below.
  { name: "University of Northbridge", short: "Northbridge", city: "Manchester", region: "north-west-england", type: "public", lat: 53.4668, lng: -2.2339, pc: "M13", tier: 2, accommodation: true, founded: 1892, pop: 31200, intl: 28, rank: 34 },
  { name: "Irwell Valley University", short: "Irwell Valley", city: "Manchester", region: "north-west-england", type: "public", lat: 53.4851, lng: -2.2722, pc: "M5", tier: 1, accommodation: true, founded: 1967, pop: 22400, intl: 24, rank: 71 },
  { name: "Pennine Metropolitan University", short: "Pennine Met", city: "Manchester", region: "north-west-england", type: "public", lat: 53.4708, lng: -2.2397, pc: "M15", tier: 1, accommodation: true, founded: 1970, pop: 38900, intl: 19, rank: 64 },
  { name: "Castlefield University", short: "Castlefield", city: "Manchester", region: "north-west-england", type: "private", lat: 53.4747, lng: -2.2520, pc: "M3", tier: 0, accommodation: false, founded: 2004, pop: 6200, intl: 41 },
  { name: "St Ann's University Manchester", short: "St Ann's", city: "Manchester", region: "north-west-england", type: "public", lat: 53.4818, lng: -2.2451, pc: "M2", tier: 3, accommodation: true, founded: 1851, pop: 27100, intl: 33, rank: 22 },
  { name: "Deansgate Institute of Technology", short: "Deansgate Tech", city: "Manchester", region: "north-west-england", type: "public", lat: 53.4780, lng: -2.2490, pc: "M3", tier: 1, accommodation: true, founded: 1992, pop: 14800, intl: 22, rank: 88 },
  // Elsewhere
  { name: "Thameside University", short: "Thameside", city: "London", region: "london", type: "public", lat: 51.5033, lng: -0.0789, pc: "SE1", tier: 3, accommodation: true, founded: 1826, pop: 36500, intl: 46, rank: 15 },
  { name: "Royal Docklands University", short: "Royal Docklands", city: "London", region: "london", type: "public", lat: 51.5076, lng: 0.0657, pc: "E16", tier: 1, accommodation: true, founded: 1992, pop: 21800, intl: 38, rank: 79 },
  { name: "Kingsgate College London", short: "Kingsgate", city: "London", region: "london", type: "college", lat: 51.5203, lng: -0.1170, pc: "WC1", tier: 2, accommodation: true, founded: 1898, pop: 9400, intl: 52, rank: 41 },
  { name: "University of Edgbaston Vale", short: "Edgbaston Vale", city: "Birmingham", region: "west-midlands", type: "public", lat: 52.4508, lng: -1.9305, pc: "B15", tier: 2, accommodation: true, founded: 1900, pop: 34200, intl: 25, rank: 28 },
  { name: "Coventry Spires University", short: "Coventry Spires", city: "Coventry", region: "west-midlands", type: "public", lat: 52.4068, lng: -1.5005, pc: "CV1", tier: 1, accommodation: true, founded: 1970, pop: 29800, intl: 35, rank: 52 },
  { name: "Aire University", short: "Aire", city: "Leeds", region: "yorkshire-and-the-humber", type: "public", lat: 53.8067, lng: -1.5550, pc: "LS2", tier: 2, accommodation: true, founded: 1904, pop: 37600, intl: 23, rank: 31 },
  { name: "Don Valley University", short: "Don Valley", city: "Sheffield", region: "yorkshire-and-the-humber", type: "public", lat: 53.3811, lng: -1.4701, pc: "S10", tier: 2, accommodation: true, founded: 1905, pop: 29100, intl: 27, rank: 38 },
  { name: "Trent Valley University", short: "Trent Valley", city: "Nottingham", region: "east-midlands", type: "public", lat: 52.9387, lng: -1.1965, pc: "NG7", tier: 2, accommodation: true, founded: 1881, pop: 33700, intl: 26, rank: 26 },
  { name: "Avon Harbour University", short: "Avon Harbour", city: "Bristol", region: "south-west-england", type: "public", lat: 51.4585, lng: -2.6030, pc: "BS8", tier: 3, accommodation: true, founded: 1876, pop: 28400, intl: 29, rank: 18 },
  { name: "Tyneside University", short: "Tyneside", city: "Newcastle upon Tyne", region: "north-east-england", type: "public", lat: 54.9799, lng: -1.6146, pc: "NE1", tier: 1, accommodation: true, founded: 1963, pop: 26500, intl: 21, rank: 47 },
  { name: "Clyde University of Technology", short: "Clyde Tech", city: "Glasgow", region: "scotland", type: "public", lat: 55.8621, lng: -4.2424, pc: "G1", tier: 2, accommodation: true, founded: 1796, pop: 24300, intl: 24, rank: 36 },
  { name: "Lothian University", short: "Lothian", city: "Edinburgh", region: "scotland", type: "public", lat: 55.9445, lng: -3.1892, pc: "EH8", tier: 3, accommodation: true, founded: 1583, pop: 35900, intl: 42, rank: 12 },
  { name: "Taff University", short: "Taff", city: "Cardiff", region: "wales", type: "public", lat: 51.4866, lng: -3.1789, pc: "CF10", tier: 1, accommodation: true, founded: 1883, pop: 31800, intl: 20, rank: 44 },
  { name: "Lagan University Belfast", short: "Lagan", city: "Belfast", region: "northern-ireland", type: "public", lat: 54.5844, lng: -5.9342, pc: "BT7", tier: 1, accommodation: false, founded: 1845, pop: 24600, intl: 18, rank: 58 },
  { name: "Northgate Business School", short: "Northgate", city: "London", region: "london", type: "private", lat: 51.5155, lng: -0.0922, pc: "EC2", tier: 1, accommodation: false, founded: 2011, pop: 3100, intl: 71, templates: ["mba", "msc-fin", "msc-mkt", "msc-ib", "pre-masters", "found-bus"] },
];

const MANCHESTER_FIXTURE_SHORTS = new Set(["Northbridge", "Irwell Valley", "Pennine Met", "Castlefield", "St Ann's", "Deansgate Tech"]);

function domainFor(short: string) {
  return `https://www.${slugify(short).replace(/-/g, "")}.ac.example`;
}

const PTE_FOR_IELTS: Record<string, number> = { "4.5": 30, "5": 36, "5.5": 42, "6": 50, "6.5": 58, "7": 65, "7.5": 73, "8": 79 };
const pteFor = (ielts: number) => PTE_FOR_IELTS[String(ielts)] ?? 58;

function englishReqs(overall: number, min: number, url: string, ay: string, writing?: number, fixed = false): EnglishRequirement[] {
  const comps: Record<Skill, number> = { listening: min, reading: min, writing: writing ?? min, speaking: min };
  const p = fixed ? verified(url, ay) : prov(url, ay);
  const pteComps = Object.fromEntries(Object.entries(comps).map(([k, v]) => [k, pteFor(v)])) as Record<Skill, number>;
  return [
    { test: "ielts_academic", overall, components: comps, provenance: p },
    { test: "pte_academic", overall: pteFor(overall), components: pteComps, provenance: { ...p } },
  ];
}

function academicReqs(level: DegreeLevel, tier: number, url: string, ay: string, fixed = false): AcademicRequirement[] {
  const p = () => (fixed ? verified(url, ay) : prov(url, ay));
  if (level === "postgraduate_taught") {
    const cls = tier >= 3 ? "a UK 2:1 (upper second-class) honours degree" : tier >= 1 ? "a UK 2:2 (lower second-class) honours degree or above" : "a UK honours degree or equivalent";
    const rows: AcademicRequirement[] = [{ description: `${cls[0]!.toUpperCase()}${cls.slice(1)} in a relevant subject, or international equivalent.`, source_country: null, provenance: p() }];
    if (fixed || chance(0.5)) {
      const np = [50, 55, 60, 65][Math.min(3, tier)]!;
      rows.push(
        { description: `Nepal: Bachelor's degree (4-year) with ${np}% or CGPA ${(np / 21.6).toFixed(1)}`, source_country: "NP", min_grade_normalised: np, provenance: p() },
        { description: `India: Bachelor's degree with ${np + 5}% or CGPA ${((np + 5) / 10).toFixed(1)}/10`, source_country: "IN", min_grade_normalised: np + 5, provenance: p() },
        { description: `Bangladesh: Bachelor's degree with CGPA ${(2.5 + tier * 0.2).toFixed(1)}/4.0`, source_country: "BD", min_grade_normalised: 55 + tier * 5, provenance: p() },
        { description: `Nigeria: Bachelor's degree with ${tier >= 2 ? "Second Class Upper" : "Second Class Lower"}`, source_country: "NG", min_grade_normalised: tier >= 2 ? 60 : 50, provenance: p() },
      );
    }
    return rows;
  }
  if (level === "undergraduate") {
    return [
      { description: `A-levels ${["CCC", "BCC", "BBB", "AAB"][Math.min(3, tier)]} or international equivalent.`, source_country: null, provenance: p() },
      { description: `Nepal: NEB Grade 12 with GPA ${(2.6 + tier * 0.3).toFixed(1)}`, source_country: "NP", min_grade_normalised: 60 + tier * 5, provenance: p() },
      { description: `Nigeria: WAEC/NECO with 5 credits including English and Maths`, source_country: "NG", provenance: p() },
    ];
  }
  return [{ description: "Completion of secondary school (e.g. NEB Grade 12, WAEC, HSC) with good grades. Direct entry to year 1 is not possible.", source_country: null, provenance: p() }];
}

function makeIntakes(url: string, months: number[], tier: number, fixed = false): Intake[] {
  const out: Intake[] = [];
  const add = (month: number, year: number) => {
    const ay = month >= 8 ? `${year}/${String(year + 1).slice(2)}` : `${year - 1}/${String(year).slice(2)}`;
    const startDay = month === 9 ? between(18, 28) : between(15, 27);
    // Deadlines: Jan intake → late Nov/Dec 2026 (soon), Sep → Jun/Jul.
    const dl = month === 1 ? isoDate(year - 1, pick([11, 11, 12, 12]), between(15, 30)) : month === 5 ? isoDate(year, 3, between(1, 31)) : isoDate(year, tier >= 3 ? 6 : 7, between(1, 30));
    out.push({
      id: ulid(`intake:${url}:${year}-${month}`), month, year, start_date: isoDate(year, month, startDay),
      application_deadline: chance(0.08) && !fixed ? null : dl,
      deposit_deadline: month === 9 ? isoDate(year, 8, between(1, 15)) : null,
      cas_deadline: null,
      provenance: fixed ? verified(url, ay) : prov(url, ay, chance(0.9) ? "verified" : "stale"),
    });
  };
  if (months.includes(1)) add(1, 2027);
  if (months.includes(5)) add(5, 2027);
  if (months.includes(9)) add(9, 2027);
  if (months.includes(1)) add(1, 2028);
  return out;
}

function makeFees(url: string, tuition: number | null, level: DegreeLevel, subjects: string[], fixed = false, statusOverride?: VerificationStatus): Fee[] {
  const ay = "2027/28";
  const extra = { effective_from: "2027-08-01", effective_to: "2028-07-31" };
  const fees: Fee[] = [];
  if (tuition !== null) {
    const st = statusOverride ?? (fixed ? "verified" : randomStatus());
    fees.push({ type: "tuition_international", period: "per_year", amount_minor: tuition * 100, currency: "GBP", notes: null,
      provenance: fixed ? { ...verified(url, ay), ...extra } : prov(url, ay, st, extra) });
  }
  if (level === "postgraduate_taught" || level === "pre_masters") {
    fees.push({ type: "deposit", period: "one_off", amount_minor: pick([2000, 3000, 4000, 5000]) * 100, currency: "GBP", notes: "Deducted from your first-year tuition.",
      provenance: fixed ? verified(url, ay) : prov(url, ay, "verified") });
  }
  if (subjects.some((s) => s.includes("engineering")) && chance(0.6)) {
    fees.push({ type: "bench", period: "one_off", amount_minor: pick([500, 750, 1000]) * 100, currency: "GBP", notes: "Lab consumables and safety equipment.", provenance: prov(url, ay, "verified") });
  }
  if (level === "undergraduate" && subjects.includes("nursing")) {
    fees.push({ type: "placement", period: "per_year", amount_minor: 45000, currency: "GBP", notes: "Uniform, DBS check and travel to placements (approximate).", provenance: prov(url, ay, "verified") });
  }
  return fees;
}

function otherReqs(t: Template, url: string, ay: string): OtherRequirement[] {
  const out: OtherRequirement[] = [];
  if (t.workExp) out.push({ kind: "work_experience", description: "At least 3 years of full-time professional work experience.", is_mandatory: true, provenance: prov(url, ay, "verified") });
  else if (t.level === "postgraduate_taught") out.push({ kind: "work_experience", description: "Not required.", is_mandatory: false, provenance: prov(url, ay, "verified") });
  if (t.interview) out.push({ kind: "interview", description: t.key === "mba" ? "Shortlisted applicants are invited to an online interview." : "Values-based interview (online) as part of selection.", is_mandatory: true, provenance: prov(url, ay, "verified") });
  return out;
}

const universities: University[] = [];
const courses: Course[] = [];

function addCourse(uni: University, seed: UniSeed, t: Template, opts: {
  tuition?: number | null; intakeMonths?: number[]; ielts?: [number, number]; writing?: number; titleOverride?: string;
  slugSuffix?: string; fixed?: boolean; generalOnly?: boolean; tuitionStatus?: VerificationStatus; placement?: boolean; published_at?: string;
} = {}) {
  const fixed = !!opts.fixed;
  const title = opts.titleOverride ?? t.title;
  const slug = slugify(`${t.award.replace(/\(hons\)/i, "")} ${title}`) + (opts.slugSuffix ? `-${opts.slugSuffix}` : "");
  const courseUrl = `${uni.website_url}/study/${slug}`;
  const ay = "2027/28";
  const tierAdj = [-2500, 0, 1500, 4000][Math.min(3, seed.tier)]!;
  const tuition = opts.tuition !== undefined ? opts.tuition : chance(0.03) ? null : round(t.base + tierAdj + between(-1500, 2000), 50);
  const [io, im] = opts.ielts ?? (seed.tier >= 3 && t.ielts[0] < 7 ? [t.ielts[0] + 0.5, t.ielts[1] + 0.5] as [number, number] : t.ielts);
  const intakeMonths = opts.intakeMonths ?? [9, ...(chance(0.4) ? [1] : []), ...(chance(0.1) ? [5] : [])];
  const placement = opts.placement ?? (t.placementChance ? chance(t.placementChance) : false);
  const duration = placement && t.level === "postgraduate_taught" ? 24 : placement && t.level === "undergraduate" ? 48 : t.months;
  const modules: Module[] = t.modules.map((name, i) => ({ name, credits: name === "Dissertation" ? 60 : name.includes("Project") ? 40 : 15, core: i < 3 || name === "Dissertation" }));
  const subjects = t.subjects.map(subj);
  const generalOnly = opts.generalOnly ?? (!fixed && chance(0.04));
  const course: Course = {
    id: ulid(`course:${uni.slug}/${slug}`), slug, title, award: t.award, degree_level: t.level, study_mode: chance(0.08) && !fixed ? "part_time" : "full_time",
    duration_months: duration, has_placement: placement, placement_duration_months: placement ? 12 : null,
    summary: `${t.award} ${title} at ${uni.short_name}: ${t.modules.slice(0, 3).join(", ").toLowerCase()} and more, taught in ${uni.city}.`,
    description: `This ${duration}-month ${t.award} develops advanced knowledge in ${subjects.map((s) => s.name.toLowerCase()).join(" and ")}. You'll study core modules alongside optional specialisms, work on real-world projects with industry partners, and complete an independent ${t.level === "undergraduate" ? "final-year project" : "dissertation"}.${placement ? " An optional 12-month industry placement extends the course." : ""}`,
    modules, career_outcomes: t.careers, course_url: courseUrl,
    university_slug: uni.slug, campus: uni.campuses[0]!, subjects,
    intakes: makeIntakes(courseUrl, intakeMonths, seed.tier, fixed),
    fees: makeFees(courseUrl, tuition, t.level, t.subjects, fixed, opts.tuitionStatus),
    requirements: {
      english: generalOnly ? [] : englishReqs(io, im, courseUrl, ay, opts.writing, fixed),
      academic: academicReqs(t.level, seed.tier, courseUrl, ay, fixed),
      other: otherReqs(t, courseUrl, ay),
    },
    scholarship_ids: [],
    status: "published",
    published_at: opts.published_at ?? `2026-${String(between(3, 10)).padStart(2, "0")}-${String(between(1, 28)).padStart(2, "0")}T10:00:00Z`,
  };
  course.scholarship_ids = uni.scholarships.filter((s) => s.degree_levels.includes(t.level) && (fixed || chance(0.7))).map((s) => s.id);
  courses.push(course);
  return course;
}

function makeAccommodation(seed: UniSeed, url: string): AccommodationOption[] {
  if (!seed.accommodation) return [];
  const london = seed.city === "London";
  const n = between(2, 5);
  const names = ["Riverside Halls", "Oak House", "The Foundry", "Victoria Court", "Greenway Village", "Mill Street Studios", "Canal Wharf"];
  return Array.from({ length: n }, (_, i) => {
    const type = i === n - 1 && chance(0.6) ? "private_halls" : i === 0 ? "university_halls" : pick(["university_halls", "private_halls", "studio"] as const);
    const base = (london ? 210 : 125) + between(0, 50);
    const room_types = [
      { room_type: "Standard (shared bathroom)", weekly_minor: base * 100, contract_weeks: pick([40, 42, 44]) },
      { room_type: "En-suite", weekly_minor: (base + between(25, 45)) * 100, contract_weeks: pick([44, 48, 51]) },
      ...(type === "studio" || chance(0.4) ? [{ room_type: "Studio", weekly_minor: (base + between(70, 120)) * 100, contract_weeks: 51 }] : []),
    ];
    return {
      id: ulid(`acc:${seed.name}:${i}`), name: names[(i + seed.name.length) % names.length]!, type, distance_text: `${between(2, 25)} min walk to campus`,
      room_types, bills_included: chance(0.85), currency: "GBP" as const, provenance: prov(`${url}/accommodation`, "2027/28", "verified"),
    };
  });
}

function makeScholarships(seed: UniSeed, url: string): Scholarship[] {
  const pool = [
    { name: "International Excellence Scholarship", amount: "£3,000 off tuition", auto: true, levels: ["postgraduate_taught"] as DegreeLevel[], nat: null },
    { name: "South Asia Merit Award", amount: "£2,000 off tuition", auto: false, levels: ["postgraduate_taught", "undergraduate"] as DegreeLevel[], nat: ["NP", "IN", "BD", "LK", "PK"] },
    { name: "Africa Future Leaders Scholarship", amount: "50% tuition reduction", auto: false, levels: ["postgraduate_taught"] as DegreeLevel[], nat: ["NG", "GH", "KE"] },
    { name: "Vice-Chancellor's Global Award", amount: "£5,000 off tuition", auto: false, levels: ["undergraduate"] as DegreeLevel[], nat: null },
    { name: "Early Payment Discount", amount: "£1,000 off when paid in full before enrolment", auto: true, levels: ["postgraduate_taught", "undergraduate", "foundation", "pre_masters"] as DegreeLevel[], nat: null },
  ];
  const n = between(1, 3);
  const chosen = shuffle(pool).slice(0, n);
  return chosen.map((s) => ({
    id: ulid(`sch:${seed.name}:${s.name}`), name: s.name, amount_text: s.amount, is_automatic: s.auto,
    deadline: s.auto ? null : isoDate(2027, pick([3, 4, 5, 6]), between(1, 30)),
    url: `${url}/scholarships/${slugify(s.name)}`, eligible_nationalities: s.nat, degree_levels: s.levels,
    provenance: prov(`${url}/scholarships`, "2027/28", "verified"),
  }));
}

for (const seed of U) {
  const url = domainFor(seed.short);
  const region = REGIONS.find((r) => r.slug === seed.region)!;
  const london = seed.city === "London";
  const uni: University = {
    id: ulid(`uni:${slugify(seed.name)}`), slug: slugify(seed.name), name: seed.name, short_name: seed.short, type: seed.type,
    logo: { initials: seed.short.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(), hue: Math.floor(rand() * 360) },
    city: seed.city, city_slug: slugify(seed.city), region: region.label, region_slug: region.slug, nation: region.nation,
    website_url: url,
    overview: `${seed.name} is a ${seed.type === "private" ? "private" : seed.type === "college" ? "specialist" : "public"} university in ${seed.city}, founded in ${seed.founded}. It has around ${seed.pop.toLocaleString("en-GB")} students, ${seed.intl}% of whom come from outside the UK. Teaching is organised across faculties of business, engineering, computing and health, with strong links to employers in ${region.label}.`,
    founded: seed.founded, student_population: seed.pop, international_pct: seed.intl,
    rankings: seed.rank ? [{ publisher: "Sample League Table", year: 2026, rank: seed.rank, source_url: "https://example.org/sample-league-table", sample: true }] : [],
    campuses: [{ name: chance(0.5) ? "City Campus" : "Main Campus", city: seed.city, postcode: `${seed.pc} ${between(1, 9)}${pick(["AA", "BD", "PL", "QS", "XY"])}`, lat: seed.lat, lng: seed.lng }],
    accommodation: makeAccommodation(seed, url),
    scholarships: makeScholarships(seed, url),
    // Excludes rent — accommodation is its own line in the cost estimate (04 §6.2). See BRAINSTORM.md open question.
    living_cost_guidance: { city: seed.city, amount_minor: london ? 78000 : between(56, 64) * 1000, period: "per_month", currency: "GBP", source_url: "https://example.org/living-costs-guidance", verified_at: "2026-09-01T00:00:00Z" },
    general_english: { test: "ielts_academic", overall: 6.0, min_component: 5.5, provenance: prov(`${url}/international/english`, "2027/28", "verified") },
    country_iso2: "GB", status: "published", sample: true,
  };
  universities.push(uni);

  const isFixture = MANCHESTER_FIXTURE_SHORTS.has(seed.short);
  const pool = seed.templates ?? T.map((t) => t.key).filter((k) => !(isFixture && k === "msc-cs"));
  const count = seed.templates ? pool.length : Math.min(pool.length, seed.count ?? between(7, 12));
  const chosen = new Set<string>(seed.templates ?? []);
  if (!seed.templates) {
    if (!isFixture && seed.region !== "scotland") chosen.add("msc-ds"); // data_science_england_budget coverage
    while (chosen.size < count) chosen.add(pick(pool));
  }
  for (const key of chosen) addCourse(uni, seed, T.find((t) => t.key === key)!);
}

/* ---------- manchester_msc_cs fixture (09 §6.2) — must exist exactly ---------- */
const byShort = (s: string) => ({ uni: universities.find((u) => u.short_name === s)!, seed: U.find((u) => u.short === s)! });
const cs = T.find((t) => t.key === "msc-cs")!;
const fx = { fixed: true, placement: false } as const;
{
  const a = byShort("Northbridge");
  addCourse(a.uni, a.seed, cs, { ...fx, tuition: 15500, intakeMonths: [9], ielts: [6.0, 5.5] });
  addCourse(a.uni, a.seed, cs, { ...fx, tuition: 21000, intakeMonths: [9], ielts: [6.5, 6.0], titleOverride: "Advanced Computer Science" });
  const b = byShort("Irwell Valley");
  addCourse(b.uni, b.seed, cs, { ...fx, tuition: 17000, intakeMonths: [9], ielts: [6.5, 6.0] });
  addCourse(b.uni, b.seed, cs, { ...fx, tuition: 17000, intakeMonths: [1], ielts: [6.5, 6.0], titleOverride: "Computer Science (January start)", slugSuffix: "january" });
  const c = byShort("Pennine Met");
  addCourse(c.uni, c.seed, cs, { ...fx, tuition: 17950, intakeMonths: [9], ielts: [6.5, 6.0], published_at: "2026-10-28T10:00:00Z" });
  addCourse(c.uni, c.seed, cs, { ...fx, tuition: 18500, intakeMonths: [9], ielts: [6.5, 6.0], titleOverride: "Computer Science with Artificial Intelligence" });
  const d = byShort("Castlefield");
  addCourse(d.uni, d.seed, cs, { ...fx, tuition: 16000, intakeMonths: [9], ielts: [6.5, 6.0] });
  const e = byShort("St Ann's");
  addCourse(e.uni, e.seed, cs, { ...fx, tuition: 16500, intakeMonths: [9], ielts: [7.0, 6.5] });
  const f = byShort("Deansgate Tech");
  addCourse(f.uni, f.seed, cs, { ...fx, tuition: 16800, intakeMonths: [9], ielts: [6.5, 6.0], writing: 6.5 });
}

export const UNIVERSITIES: readonly University[] = universities;
export const COURSES: readonly Course[] = courses;

export const universityBySlug = (slug: string) => UNIVERSITIES.find((u) => u.slug === slug);
export const courseById = (id: string) => COURSES.find((c) => c.id === id);
export const courseBySlugs = (uniSlug: string, courseSlug: string) => COURSES.find((c) => c.university_slug === uniSlug && c.slug === courseSlug);
export const CITIES = Array.from(new Map(UNIVERSITIES.map((u) => [u.city_slug, { slug: u.city_slug, label: u.city, region_slug: u.region_slug }])).values());
