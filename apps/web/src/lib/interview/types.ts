/** Shapes returned by core-api for interviews (docs/spec/12 §7–9). Mirrors InterviewController and ReportBuilder. */

export type InterviewTypeCode = "uk_pre_cas" | "uk_ukvi";
export type Format = "recorded" | "live";
export type Mode = "real_conditions" | "practice";
export type Readiness = "ready" | "borderline" | "not_ready";
export type PipelineState = "not_started" | "queued" | "transcribing" | "evaluating" | "completed" | "failed";
export type SessionStatus = "scheduled" | "in_progress" | "completed" | "evaluating" | "evaluated" | "abandoned" | "failed";

export interface Template {
  public_id: string; key: string; name: string; format: Format; purpose: "full" | "demo"; question_count: number;
  prep_seconds: number; answer_seconds: number; max_follow_ups: number; id_check: boolean; expected_minutes: number | null;
  interview_type: InterviewTypeCode; interview_type_name: string; run_by: string; description: string; university: string | null;
  credit_type: "demo" | "interview"; can_start: boolean;
  interaction_style: InteractionStyle; guidance_summary: string | null; version: number; university_id: string | null;
}

export type InteractionStyle = "ai_recorded" | "ai_live" | "human_simulation";
export interface University { id: string; name: string; short_name: string | null; city: string | null; former_names: string[] }
export interface Stage { type: "id_check" | "intro" | "questions" | "closing"; text?: string | null }
export const STYLE_LABEL: Record<InteractionStyle, string> = {
  ai_recorded: "Recorded (AI)", ai_live: "Live AI interviewer", human_simulation: "Human-style interview (simulated)",
};

export interface Attempt { id: string; attempt: number; status: string; submitted: boolean; duration_ms: number | null }

export interface SessionQuestion {
  position: number; text: string; topic: string | null; is_follow_up: boolean; shown_at: string | null; answer_started_at: string | null;
  answer_ended_at: string | null; timed_out: boolean; attempts: Attempt[];
}

export interface TemplateSnapshot {
  key: string | null; name: string; purpose: "full" | "demo"; format: Format; question_count: number; prep_seconds: number;
  answer_seconds: number; max_follow_ups: number; id_check: boolean; interview_type: InterviewTypeCode;
  interaction_style?: InteractionStyle; stages?: Stage[]; university?: string | null; guidance_summary?: string | null;
  presentation?: { show_question_text?: boolean; show_timer?: boolean; acknowledgements?: boolean };
  interviewer?: { name?: string; role?: string };
}

export interface SessionState {
  id: string; status: SessionStatus; format: Format; mode: Mode; pipeline_state: PipelineState; template: TemplateSnapshot;
  university: string | null; course: string | null; started_at: string | null; ended_at: string | null; tab_leave_count: number;
  questions: SessionQuestion[]; answered: number; min_answers_for_report: number; retention_days: number;
}

export interface UploadTarget { method: "PUT"; url: string; headers: Record<string, string>; expires_at: string }

export interface CriterionResult { key: string; label?: string; weight?: number; score: number | null; reason?: string; ai_score?: number; reviewed?: boolean; answers_scored?: number }
export interface AnswerCriterion { key: string; level: number | null; score: number | null; evidence: string[]; reason: string; measured?: boolean }
export interface RedFlag {
  type: string; severity: "high" | "medium"; evidence: string; explanation?: string; text?: string;
  conflicts_with: { source: "application" | "earlier_answer" | "verified_fact"; ref: string } | null;
  session_question_id?: number; position?: number | null;
}

export interface ReportQuestion {
  session_question_id: number; position: number; text: string; topic: string | null; topic_label: string | null; is_follow_up: boolean; timed_out: boolean;
  provenance: { label: string; reported_as_asked: boolean; url: string | null } | null;
  answer: { id: string; duration_ms: number | null; recording_status: string; recording_expires_at: string | null; transcript_flagged_at: string | null } | null;
  transcript: { text: string; confidence: number | null; low_confidence: boolean; note: string | null; word_count: number; words_per_minute: number | null; filler_count: number } | null;
  feedback: {
    score: number; verdict: "strong" | "adequate" | "weak"; feedback: string; criteria: AnswerCriterion[]; strengths: string[]; weaknesses: string[];
    should_cover: string[]; keep_phrases: string[]; red_flags: RedFlag[]; unverifiable_claims: string[]; confidence: number | null;
    ai_score?: number; reviewed?: boolean; review_comment?: string | null;
  } | null;
}

export interface Report {
  session_id: string; status: SessionStatus; is_demo: boolean; tab_leave_count: number; flagged_for_review_at: string | null;
  pipeline: { state: PipelineState; attempts: number; error: string | null; answers: number; transcribed: number; evaluated: number };
  interview: { type: InterviewTypeCode; type_name: string; template: string | null; format: Format; mode: Mode; purpose: "full" | "demo";
    university?: string | null; interaction_style?: InteractionStyle | null; pattern_version?: number | null };
  application: { university: string | null; course: string | null; study_level: string | null };
  started_at: string | null; ended_at: string | null; end_reason: string | null;
  evaluation: null | {
    overall_score: number; readiness: Readiness; summary: string | null; strengths: string[]; improvements: string[];
    engine: string; model: string | null; prompt_version: string | null; rubric: { code: string; version: number };
    transcription: { provider: string | null; model: string | null }; completed_at: string; reviewed_by_team: boolean; review_comment: string | null;
    needs_review: boolean; criteria?: CriterionResult[]; red_flags?: RedFlag[]; prep_plan?: string[];
    recommended_questions?: { text: string; topic: string }[]; confidence?: number | null;
  };
  questions: ReportQuestion[];
}

export interface HistoryItem {
  id: string; status: SessionStatus; pipeline_state: PipelineState; interview_type: InterviewTypeCode; interview_type_name: string;
  template: string | null; purpose: "full" | "demo"; format: Format; mode: Mode; university: string | null; course: string | null;
  started_at: string | null; ended_at: string | null; overall_score: number | null; readiness: Readiness | null;
}

export interface Progress {
  credits: { demo: number; interview: number }; free_demo_used: boolean; total_sessions: number; in_progress: string | null; evaluating: number;
  by_type: Partial<Record<InterviewTypeCode, { latest: number; best: number; count: number }>>;
  points: { session_id: string; type: InterviewTypeCode; completed_at: string; purpose: string; overall_score: number; criteria: Record<string, number> }[];
  topics: { code: string; label: string; average: number; answers: number }[];
}

export const READINESS: Record<Readiness, { label: string; tone: "success" | "warning" | "danger"; body: string }> = {
  ready: { label: "Interview-ready", tone: "success", body: "You sound prepared on most topics. Keep practising the weaker ones." },
  borderline: { label: "Getting there", tone: "warning", body: "Some answers are solid, but a few would raise questions. Fix the points below and try again." },
  not_ready: { label: "Needs work", tone: "danger", body: "Several answers would raise doubts in a real interview. Start with the red flags and weakest topics." },
};

export const TYPE_NAME: Record<InterviewTypeCode, string> = { uk_pre_cas: "Pre-CAS", uk_ukvi: "UKVI" };
