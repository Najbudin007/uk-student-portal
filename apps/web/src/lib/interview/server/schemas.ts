/** Request validation for the interview routes. Answers are user input: bounded lengths, no trust. */
import { z } from "zod";

const str = (max: number) => z.string().max(max).default("");
const money = z.number().int().nonnegative().max(100_000_000).nullable();

export const ProfileSchema = z.object({
  full_name: str(120), home_country: str(80), home_city: str(80),
  level: z.enum(["undergraduate", "postgraduate"]),
  university: str(160), course: str(200), city: str(80), intake: str(60), course_length: str(60),
  currency: z.string().length(3).default("GBP"),
  tuition_minor: money, deposit_paid_minor: money, scholarship_minor: money,
  modules: z.array(z.string().max(120)).max(20).default([]),
  previous_qualification: str(160), previous_institution: str(160), previous_grade: str(60),
  completed_year: z.number().int().min(1970).max(2100).nullable(),
  work_experience: str(600), gap_explanation: str(600), english_test: str(120),
  funding_source: z.enum(["family", "self", "loan", "scholarship", "mixed"]),
  sponsor_relation: str(60), sponsor_occupation: str(120), accommodation_plan: str(300), career_goal: str(300),
  other_universities: str(300), previous_refusals: z.boolean(), refusal_details: str(600),
  family_in_uk: z.boolean(), plans_dependants: z.boolean(),
});

export const TypeSchema = z.enum(["warm_up", "uk_pre_cas_recorded", "uk_credibility_live", "uk_ukvi_credibility"]);

const CategorySchema = z.enum([
  "intro", "why_uk", "why_university", "why_course", "course_content", "academic_background", "study_gap", "work_experience",
  "career_plans", "finances", "sponsor", "living_costs", "accommodation", "ties_home", "immigration_history", "visa_rules", "english", "dependants",
]);

export const ExchangeSchema = z.object({
  index: z.number().int().min(0).max(200),
  question_id: z.string().max(40),
  category: CategorySchema,
  question: z.string().max(600),
  is_follow_up: z.boolean(),
  answer: z.string().max(6000),
  answer_ms: z.number().nonnegative().max(3_600_000),
  prep_ms: z.number().nonnegative().max(3_600_000),
  timed_out: z.boolean(),
  has_recording: z.boolean(),
});

export const PlanRequest = z.object({ type: TypeSchema, profile: ProfileSchema, seed: z.string().max(64), personalise: z.boolean().default(true) });

export const TurnRequest = z.object({
  type: TypeSchema, profile: ProfileSchema,
  history: z.array(ExchangeSchema).max(60), latest: ExchangeSchema,
  follow_ups_used: z.number().int().min(0).max(20),
});

export const EvaluateRequest = z.object({
  config: z.object({
    id: z.string().max(64), type: TypeSchema, profile: ProfileSchema, answer_mode: z.enum(["voice", "text"]),
    started_at: z.string().max(40), engine: z.enum(["claude", "local"]),
    plan: z.array(z.object({ id: z.string().max(40), category: CategorySchema, text: z.string().max(600) })).max(30),
  }),
  exchanges: z.array(ExchangeSchema).min(1).max(60),
  left_window: z.number().int().min(0).max(1000).default(0),
});
