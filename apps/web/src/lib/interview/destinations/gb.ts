/**
 * United Kingdom (GB) interview configuration — destination-scoped per rule 7. The engine never hardcodes any of this.
 *
 * Formats modelled on what UK universities publish:
 *  - Recorded Pre-CAS (e.g. CAS Shield / Enroly style): passport shown to camera, questions appear one at a time in
 *    random order, fixed answer time, no notes or scripts, one attempt, ~20–25 min. Outcome: Pass / Resit / Fail.
 *  - Live credibility interview: video call with an admissions or compliance officer who asks follow-ups.
 *  - UKVI credibility interview: Home Office officer, answers checked against immigration records.
 * Facts below were checked on gov.uk on 2026-11-19.
 */
import type { ApplicationProfile, Category, DestinationFact, InterviewType } from "../types";

export const COUNTRY = "GB";
export const CURRENCY = "GBP";

export const FACTS: DestinationFact[] = [
  { key: "maintenance_london", label: "Living costs to show — London", value: "£1,529 per month for up to 9 months", source_url: "https://www.gov.uk/student-visa/money", verified_at: "2026-11-19" },
  { key: "maintenance_outside", label: "Living costs to show — outside London", value: "£1,171 per month for up to 9 months", source_url: "https://www.gov.uk/student-visa/money", verified_at: "2026-11-19" },
  { key: "funds_28_days", label: "How long funds must be held", value: "At least 28 days in a row, ending within 31 days of the visa application", source_url: "https://www.gov.uk/student-visa/money", verified_at: "2026-11-19" },
  { key: "dependants", label: "Bringing family", value: "Only for postgraduate research courses (PhD, doctorate or research master's) or government-sponsored students — not taught master's or bachelor's", source_url: "https://www.gov.uk/student-visa/family-members", verified_at: "2026-11-19" },
  { key: "work_hours", label: "Work during term time", value: "Degree-level students: up to 20 hours a week in term time (10 below degree level); no self-employment", source_url: "https://www.gov.uk/student-visa/what-you-can-and-cannot-do", verified_at: "2026-11-19" },
];

export const INTERVIEW_TYPES: InterviewType[] = [
  {
    code: "uk_pre_cas_recorded", country: COUNTRY, format: "recorded",
    name: "Pre-CAS video interview", short: "Pre-CAS (recorded)",
    run_by: "Your university, before it issues your CAS", minutes: "20–25 min",
    explain: "The format most universities use: questions appear on screen one at a time, you get a short time to think, then your answer is recorded with a timer. No retakes.",
    what_to_expect: ["Show your passport to the camera", "10 questions in random order", "30 seconds to think, up to 2 minutes to answer", "Recording starts automatically and you can't go back"],
    id_check: true, prep_seconds: 30, answer_seconds: 120, max_follow_ups: 0, shuffle: true,
    categories: {
      undergraduate: ["intro", "why_uk", "why_university", "why_course", "academic_background", "course_content", "finances", "living_costs", "accommodation", "career_plans"],
      postgraduate: ["intro", "why_uk", "why_university", "why_course", "academic_background", "course_content", "finances", "living_costs", "career_plans", "ties_home"],
    },
    interviewer: { name: "Compliance team", role: "Pre-recorded questions" },
  },
  {
    code: "uk_credibility_live", country: COUNTRY, format: "live",
    name: "Live credibility interview", short: "Credibility (live)",
    run_by: "Your university's admissions or compliance officer", minutes: "15–20 min",
    explain: "A video call with an officer who listens to your answers and digs deeper when something is vague or doesn't match your application.",
    what_to_expect: ["Video call with one interviewer", "About 9 questions plus follow-ups", "Up to 3 minutes per answer", "You can ask them to repeat a question"],
    id_check: true, prep_seconds: 0, answer_seconds: 180, max_follow_ups: 5, shuffle: false,
    categories: {
      undergraduate: ["intro", "why_uk", "why_university", "why_course", "course_content", "academic_background", "finances", "sponsor", "accommodation", "career_plans"],
      postgraduate: ["intro", "why_course", "why_university", "academic_background", "study_gap", "course_content", "finances", "sponsor", "career_plans", "ties_home"],
    },
    interviewer: { name: "Sarah Mitchell", role: "International Admissions Compliance" },
  },
  {
    code: "uk_ukvi_credibility", country: COUNTRY, format: "live",
    name: "UKVI credibility interview", short: "UKVI (live)",
    run_by: "UK Visas and Immigration (Home Office)", minutes: "15–20 min",
    explain: "After you apply for your visa, a Home Office officer may interview you. They focus on whether you are a genuine student, your funding, your immigration history and your plans.",
    what_to_expect: ["Identity check at the start", "Questions on funding, immigration history and plans", "Up to 3 minutes per answer", "Your answers go to the visa decision maker"],
    id_check: true, prep_seconds: 0, answer_seconds: 180, max_follow_ups: 6, shuffle: false,
    categories: {
      undergraduate: ["intro", "why_uk", "why_course", "why_university", "finances", "sponsor", "living_costs", "immigration_history", "visa_rules", "career_plans", "ties_home"],
      postgraduate: ["intro", "why_uk", "why_course", "study_gap", "why_university", "finances", "sponsor", "immigration_history", "visa_rules", "dependants", "career_plans", "ties_home"],
    },
    interviewer: { name: "Officer D. Clarke", role: "UK Visas and Immigration" },
  },
  {
    code: "warm_up", country: COUNTRY, format: "recorded",
    name: "Quick warm-up", short: "Warm-up",
    run_by: "Practice only", minutes: "5 min",
    explain: "Four core questions with relaxed timings. Good for a first try or to check your camera and microphone.",
    what_to_expect: ["4 questions", "20 seconds to think, up to 90 seconds to answer", "No ID check"],
    id_check: false, prep_seconds: 20, answer_seconds: 90, max_follow_ups: 0, shuffle: false,
    categories: { undergraduate: ["intro", "why_course", "finances", "career_plans"], postgraduate: ["intro", "why_course", "finances", "career_plans"] },
    interviewer: { name: "Practice coach", role: "Warm-up" },
  },
];

export const CATEGORY_LABEL: Record<Category, string> = {
  intro: "Introduction", why_uk: "Why the UK", why_university: "Why this university", why_course: "Why this course",
  course_content: "Course content", academic_background: "Academic background", study_gap: "Study gap",
  work_experience: "Work experience", career_plans: "Career plans", finances: "Tuition & funding", sponsor: "Sponsor",
  living_costs: "Living costs", accommodation: "Accommodation", ties_home: "Ties to home", immigration_history: "Immigration history",
  visa_rules: "Visa rules", english: "English", dependants: "Family & dependants",
};

type Variant = { text: string; level?: "undergraduate" | "postgraduate"; when?: (p: ApplicationProfile) => boolean };

/**
 * Question bank. Wording follows the topics universities list in their credibility-interview guidance
 * (why UK, why this university, modules, finances, accommodation, plans after study, immigration history).
 * Placeholders are filled from the student's application.
 */
export const QUESTION_BANK: Record<Category, Variant[]> = {
  intro: [
    { text: "Hello {first_name}. Before we begin, please introduce yourself and tell me about your most recent studies." },
    { text: "Please tell me a little about yourself: where you're from, what you've studied and what you're doing at the moment." },
  ],
  why_uk: [
    { text: "Why have you decided to study in the UK rather than in {home_country} or another country?" },
    { text: "This course, or something similar, is available in {home_country}. Why do you want to study it in the UK?" },
    { text: "Why the UK, and not countries such as Canada, Australia or the USA?" },
  ],
  why_university: [
    { text: "Why did you choose {university}? What makes it the right university for you?" },
    { text: "Which other universities did you consider or apply to, and why did you choose {university} over them?" },
    { text: "What do you know about {university} and about {city}, where you'll be living?" },
  ],
  why_course: [
    { text: "Why have you chosen to study {course}?" },
    { text: "How does {course} relate to what you have studied before, and why is it the right next step for you?", level: "postgraduate" },
    { text: "Why did you choose {course} for your undergraduate degree, and what interests you about this subject?", level: "undergraduate" },
  ],
  course_content: [
    { text: "Tell me about the course structure. Which modules will you study, and which one interests you most?" },
    { text: "Can you name two or three modules on {course} and explain what you'll learn in them?" },
    { text: "How long is the course, when does it start, and how will you be assessed?" },
  ],
  academic_background: [
    { text: "Tell me about your {prev_qual}. What did you study and what result did you get?", level: "postgraduate" },
    { text: "Tell me about your school-leaving qualification, {prev_qual}. Which subjects did you take and what were your results?", level: "undergraduate" },
    { text: "Which part of your previous studies prepares you best for this course, and why?" },
  ],
  study_gap: [
    { text: "You completed your {prev_qual} in {completed_year}. What have you been doing since then?", when: (p) => !!p.completed_year },
    { text: "What have you been doing since you finished your last qualification?" },
  ],
  work_experience: [
    { text: "Tell me about your work experience. How is it related to the course you want to study?" },
  ],
  career_plans: [
    { text: "What do you plan to do after you complete your course?" },
    { text: "What job do you hope to get after graduating, and roughly what salary would you expect in {home_country}?" },
    { text: "How will this qualification help your career in {home_country}? Can you name any employers you'd like to work for?" },
  ],
  finances: [
    { text: "What is your tuition fee for the first year, how much have you paid so far, and how will you pay the rest?" },
    { text: "How are you funding your studies and your living costs in the UK?" },
    { text: "How much is the total cost of your first year, including tuition and living costs?" },
  ],
  sponsor: [
    { text: "Who is paying for your studies? What do they do for work, and roughly what is their annual income?" },
    { text: "Tell me about your sponsor. How long have the funds been held in the account?" },
  ],
  living_costs: [
    { text: "How much money do you need to show for living costs, and how much do you expect to spend each month in {city}?" },
    { text: "How did you work out your living costs in {city}? What will your main expenses be?" },
  ],
  accommodation: [
    { text: "Where are you planning to live in {city}, and how much will it cost?" },
    { text: "Have you arranged accommodation yet? How far is it from the campus and how will you travel?" },
  ],
  ties_home: [
    { text: "What will bring you back to {home_country} after your studies?" },
    { text: "Tell me about your family and commitments in {home_country}." },
  ],
  immigration_history: [
    { text: "Have you ever been refused a visa for the UK or any other country?", when: (p) => !p.previous_refusals },
    { text: "Our records show a previous visa refusal. Can you explain what happened and what has changed since?", when: (p) => p.previous_refusals },
    { text: "Have you travelled outside {home_country} before? Do you have any family members in the UK?" },
  ],
  visa_rules: [
    { text: "Are you planning to work while you study? How many hours are you allowed to work during term time?" },
    { text: "What conditions will you have to follow while you're on a Student visa?" },
  ],
  english: [
    { text: "Which English test did you take, and how did you prepare for it?" },
  ],
  dependants: [
    { text: "Are you married, and do you plan to bring any family members with you to the UK?" },
  ],
};

export const OPENING: Record<InterviewType["format"], (t: InterviewType, p: ApplicationProfile) => string> = {
  recorded: () => "",
  live: (t, p) => `Hello ${firstName(p)}, my name is ${t.interviewer.name} and I work in ${t.interviewer.role}. This interview is to check your plans to study ${p.course} at ${p.university}. Please answer honestly and in your own words. Let's begin.`,
};

export const CLOSING: Record<InterviewType["format"], string> = {
  recorded: "That was the final question. Your answers have been submitted.",
  live: "Thank you, that's all my questions for today. You'll hear about the outcome by email.",
};

export const firstName = (p: ApplicationProfile) => p.full_name.trim().split(/\s+/)[0] || "there";
