/** Example application + scripted session for the sample report and "fill with example" in setup. Fictional data. */
import type { ApplicationProfile, Exchange, SessionConfig } from "./types";
import { planInterview } from "./engine";

export const EMPTY_PROFILE: ApplicationProfile = {
  full_name: "", home_country: "", home_city: "", level: "postgraduate",
  university: "", course: "", city: "", intake: "", course_length: "",
  currency: "GBP", tuition_minor: null, deposit_paid_minor: null, scholarship_minor: null, modules: [],
  previous_qualification: "", previous_institution: "", previous_grade: "", completed_year: null,
  work_experience: "", gap_explanation: "", english_test: "",
  funding_source: "family", sponsor_relation: "", sponsor_occupation: "", accommodation_plan: "", career_goal: "",
  other_universities: "", previous_refusals: false, refusal_details: "", family_in_uk: false, plans_dependants: false,
};

export const DEMO_PROFILE_PG: ApplicationProfile = {
  full_name: "Asha Gurung", home_country: "Nepal", home_city: "Kathmandu", level: "postgraduate",
  university: "Irwell Valley University", course: "MSc Computer Science", city: "Manchester", intake: "September 2027", course_length: "12 months",
  currency: "GBP", tuition_minor: 1_750_000, deposit_paid_minor: 500_000, scholarship_minor: 200_000,
  modules: ["Advanced Algorithms", "Machine Learning", "Cloud Computing", "Secure Software Development", "MSc Dissertation"],
  previous_qualification: "BSc CSIT", previous_institution: "Tribhuvan University", previous_grade: "72%", completed_year: 2025,
  work_experience: "Working as a junior developer at a fintech company in Lalitpur since August 2025",
  gap_explanation: "Working as a junior developer and preparing for IELTS",
  english_test: "IELTS Academic 6.5 (no band below 5.5)",
  funding_source: "family", sponsor_relation: "father", sponsor_occupation: "owner of a hardware business in Kathmandu",
  accommodation_plan: "Riverside Halls, en-suite room, 10 minutes' walk from campus",
  career_goal: "a machine learning engineer at a fintech company in Nepal",
  other_universities: "Pennine Metropolitan University and University of Northbridge",
  previous_refusals: false, refusal_details: "", family_in_uk: false, plans_dependants: false,
};

export const DEMO_PROFILE_UG: ApplicationProfile = {
  ...DEMO_PROFILE_PG,
  full_name: "Tunde Bakare", home_country: "Nigeria", home_city: "Lagos", level: "undergraduate",
  course: "BSc (Hons) Business Management", course_length: "3 years", tuition_minor: 1_500_000, deposit_paid_minor: 300_000, scholarship_minor: null,
  modules: ["Principles of Management", "Business Economics", "Marketing Fundamentals", "Accounting for Business"],
  previous_qualification: "WAEC (WASSCE)", previous_institution: "Kings College Lagos", previous_grade: "6 credits including English and Maths", completed_year: 2026,
  work_experience: "", gap_explanation: "", english_test: "IELTS Academic 6.0",
  sponsor_relation: "mother", sponsor_occupation: "civil servant at the Lagos State Ministry of Finance",
  career_goal: "join my family's logistics company as a management trainee",
  other_universities: "Pennine Metropolitan University",
};

/** Scripted answers with deliberate mistakes so the sample report shows red flags being caught. */
const SCRIPT: Record<string, string> = {
  intro: "I'm Asha Gurung from Kathmandu. I finished my BSc CSIT at Tribhuvan University in 2025 with 72 percent, and since then I've been working as a junior developer at a fintech company in Lalitpur.",
  why_uk: "Because the UK master's is only one year, so it's cheaper overall, and the course is more practical with industry projects. In Nepal there is no master's that covers machine learning and cloud in the same depth.",
  why_university: "My agent suggested Irwell Valley because it was easy to get an offer. I also looked at Pennine Met and Northbridge, but Irwell had lower fees and a good scholarship in Manchester.",
  why_course: "I liked programming in my bachelor's and at work I build payment APIs. I want to become a machine learning engineer, so this MSc fits because it has machine learning and cloud modules.",
  academic_background: "I studied BSc CSIT at Tribhuvan University. I got 72 percent. My final year project was a fraud detection model using Python, which is related to machine learning.",
  course_content: "Um, I'm not sure of the exact names, it's about algorithms and programming and some data things.",
  finances: "The tuition is around 15,000 pounds and my uncle will pay it from his savings.",
  living_costs: "I think around 300 pounds per month is enough, I checked online.",
  career_plans: "After graduating I want to work in the UK for a few years and maybe get PR, then decide.",
  ties_home: "My parents and my younger brother live in Kathmandu, and my father has a hardware business there. My current company said I can come back after the course.",
};

export function demoSession(): { config: SessionConfig; exchanges: Exchange[] } {
  const profile = DEMO_PROFILE_PG;
  const plan = planInterview("uk_pre_cas_recorded", profile, "demo-seed");
  const config: SessionConfig = { id: "demo", type: "uk_pre_cas_recorded", profile, answer_mode: "voice", started_at: "2026-11-18T09:00:00Z", plan, engine: "local" };
  const exchanges: Exchange[] = plan.map((q, index) => {
    const answer = SCRIPT[q.category] ?? "I'm not sure.";
    return { index, question_id: q.id, category: q.category, question: q.text, is_follow_up: false, answer, answer_ms: Math.max(8000, answer.split(/\s+/).length * 420), prep_ms: 18000, timed_out: false, has_recording: false };
  });
  return { config, exchanges };
}
