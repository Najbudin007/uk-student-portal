/**
 * Shared types for the AI mock interview engine (docs/spec/07 §1).
 * Used by the browser (session runtime, report UI) and the server routes (Claude calls), so keep this file
 * free of runtime imports.
 */

export type StudyLevel = "undergraduate" | "postgraduate";

/** recorded = one-way video platform (CAS Shield / Enroly style). live = video call with an interviewer who follows up. */
export type InterviewFormat = "recorded" | "live";

export type InterviewTypeCode = "warm_up" | "uk_pre_cas_recorded" | "uk_credibility_live" | "uk_ukvi_credibility";

/** Destination-scoped interview type (07 §1.1, rule 7: `interview_types.country_id`). */
export interface InterviewType {
  code: InterviewTypeCode;
  country: string;
  format: InterviewFormat;
  name: string;
  short: string;
  run_by: string;
  minutes: string;
  explain: string;
  what_to_expect: string[];
  id_check: boolean;
  /** Seconds to think before recording starts (recorded format only). */
  prep_seconds: number;
  /** Hard cut-off per answer. */
  answer_seconds: number;
  /** Follow-ups the interviewer may ask in total (live format); 0 for recorded. */
  max_follow_ups: number;
  categories: { undergraduate: Category[]; postgraduate: Category[] };
  /** Recorded platforms randomise question order after the introduction. */
  shuffle: boolean;
  interviewer: { name: string; role: string };
}

/** A fact the interviewer and evaluator may rely on, with provenance (rule 4). */
export interface DestinationFact { key: string; label: string; value: string; source_url: string; verified_at: string }

export type Category =
  | "intro" | "why_uk" | "why_university" | "why_course" | "course_content" | "academic_background"
  | "study_gap" | "work_experience" | "career_plans" | "finances" | "sponsor" | "living_costs"
  | "accommodation" | "ties_home" | "immigration_history" | "visa_rules" | "english" | "dependants";

export type FundingSource = "family" | "self" | "loan" | "scholarship" | "mixed";

/** What the student told the university in their application. The interviewer checks answers against this. */
export interface ApplicationProfile {
  full_name: string;
  home_country: string;
  home_city: string;
  level: StudyLevel;
  university: string;
  course: string;
  city: string;
  intake: string;
  course_length: string;
  /** Money in integer minor units (rule 11), currency below. */
  currency: string;
  tuition_minor: number | null;
  deposit_paid_minor: number | null;
  scholarship_minor: number | null;
  modules: string[];
  previous_qualification: string;
  previous_institution: string;
  previous_grade: string;
  completed_year: number | null;
  work_experience: string;
  gap_explanation: string;
  english_test: string;
  funding_source: FundingSource;
  sponsor_relation: string;
  sponsor_occupation: string;
  accommodation_plan: string;
  career_goal: string;
  other_universities: string;
  previous_refusals: boolean;
  refusal_details: string;
  family_in_uk: boolean;
  plans_dependants: boolean;
}

export interface PlannedQuestion {
  id: string;
  category: Category;
  text: string;
}

export type AnswerMode = "voice" | "text";

/** One question (or follow-up) and the student's answer. */
export interface Exchange {
  index: number;
  question_id: string;
  category: Category;
  question: string;
  is_follow_up: boolean;
  answer: string;
  answer_ms: number;
  prep_ms: number;
  timed_out: boolean;
  has_recording: boolean;
}

export type Severity = "high" | "medium";
export interface RedFlag { exchange_index: number; severity: Severity; text: string }

export interface SessionConfig {
  id: string;
  type: InterviewTypeCode;
  profile: ApplicationProfile;
  answer_mode: AnswerMode;
  started_at: string;
  plan: PlannedQuestion[];
  engine: Engine;
}

export type Engine = "claude" | "local";

export type CriterionKey = "knowledge" | "rationale" | "financial" | "consistency" | "intent" | "communication";

export interface CriterionScore { key: CriterionKey; label: string; weight: number; score: number; comment: string }

export interface QuestionFeedback {
  exchange_index: number;
  score: number;
  verdict: "strong" | "adequate" | "weak";
  feedback: string;
  better_answer: string;
}

export interface DeliveryMetrics {
  answered: number;
  total: number;
  avg_words: number;
  words_per_minute: number | null;
  filler_per_100: number;
  timed_out: number;
  very_short: number;
  avg_answer_seconds: number;
  left_window: number;
}

/** Real outcomes are Pass / Resit / Fail. We never predict them (rule 6), so readiness is phrased as preparation. */
export type Readiness = "ready" | "borderline" | "not_ready";

export interface InterviewReport {
  session_id: string;
  readiness: Readiness;
  overall: number;
  summary: string;
  criteria: CriterionScore[];
  red_flags: RedFlag[];
  strengths: string[];
  improvements: string[];
  per_question: QuestionFeedback[];
  delivery: DeliveryMetrics;
  prep_plan: string[];
  engine: Engine;
  model: string | null;
  created_at: string;
}

export interface StoredSession {
  config: SessionConfig;
  exchanges: Exchange[];
  report: InterviewReport | null;
  status: "completed" | "ended_early";
  ended_at: string;
}
