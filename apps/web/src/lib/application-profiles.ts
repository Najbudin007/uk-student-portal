"use client";
/**
 * Application profiles live in core-api (docs/spec/12 §5.2–5.3), one per university and course.
 * The interview engine still uses its own ApplicationProfile shape; these helpers convert between the two.
 */
import { api } from "./api";
import type { ApplicationProfile } from "./interview/types";
import type { StudentUser } from "./mock/types";

/** As stored and returned by core-api (money in minor units, rule 11). */
export interface ApiProfile {
  id: string;
  study_level: "undergraduate" | "postgraduate";
  university_name: string; course_name: string; city: string;
  intake_year: number; intake_month: number; course_length_months: number | null; modules: string[];
  currency: string; tuition_minor: number; deposit_paid_minor: number | null; scholarship_minor: number | null;
  funding_source: ApplicationProfile["funding_source"]; sponsor_relation: string | null; sponsor_occupation: string | null;
  previous_qualification: string; previous_institution: string; previous_grade: string | null; completed_year: number;
  gap_explanation: string | null; work_experience: string | null; english_test: string | null; accommodation_plan: string | null;
  career_goal: string; other_universities: string | null; previous_refusals: boolean; refusal_details: string | null;
  family_in_uk: boolean; plans_dependants: boolean; updated_at: string;
}

/** What the setup form edits: the engine profile plus the structured fields the API stores. */
export type ProfileForm = ApplicationProfile & { id?: string; intake_month: number | null; intake_year: number | null; course_length_months: number | null };

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function emptyForm(base: ApplicationProfile): ProfileForm {
  return { ...base, intake_month: 9, intake_year: new Date().getUTCFullYear() + 1, course_length_months: null };
}

export function fromApi(p: ApiProfile, base: ApplicationProfile): ProfileForm {
  return {
    ...base, id: p.id, level: p.study_level, university: p.university_name, course: p.course_name, city: p.city,
    intake_month: p.intake_month, intake_year: p.intake_year, course_length_months: p.course_length_months, modules: p.modules,
    currency: p.currency, tuition_minor: p.tuition_minor, deposit_paid_minor: p.deposit_paid_minor, scholarship_minor: p.scholarship_minor,
    funding_source: p.funding_source, sponsor_relation: p.sponsor_relation ?? "", sponsor_occupation: p.sponsor_occupation ?? "",
    previous_qualification: p.previous_qualification, previous_institution: p.previous_institution, previous_grade: p.previous_grade ?? "",
    completed_year: p.completed_year, gap_explanation: p.gap_explanation ?? "", work_experience: p.work_experience ?? "",
    english_test: p.english_test ?? "", accommodation_plan: p.accommodation_plan ?? "", career_goal: p.career_goal,
    other_universities: p.other_universities ?? "", previous_refusals: p.previous_refusals, refusal_details: p.refusal_details ?? "",
    family_in_uk: p.family_in_uk, plans_dependants: p.plans_dependants,
  };
}

function toApi(f: ProfileForm) {
  const t = (v: string) => (v.trim() === "" ? null : v.trim());
  return {
    study_level: f.level, university_name: f.university.trim(), course_name: f.course.trim(), city: f.city.trim(),
    intake_year: f.intake_year, intake_month: f.intake_month, course_length_months: f.course_length_months,
    modules: f.modules.slice(0, 6), currency: f.currency || "GBP", tuition_minor: f.tuition_minor,
    deposit_paid_minor: f.deposit_paid_minor, scholarship_minor: f.scholarship_minor, funding_source: f.funding_source,
    sponsor_relation: t(f.sponsor_relation), sponsor_occupation: t(f.sponsor_occupation), previous_qualification: f.previous_qualification.trim(),
    previous_institution: f.previous_institution.trim(), previous_grade: t(f.previous_grade), completed_year: f.completed_year,
    gap_explanation: t(f.gap_explanation), work_experience: t(f.work_experience), english_test: t(f.english_test),
    accommodation_plan: t(f.accommodation_plan), career_goal: f.career_goal.trim(), other_universities: t(f.other_universities),
    previous_refusals: f.previous_refusals, refusal_details: f.previous_refusals ? t(f.refusal_details) : null,
    family_in_uk: f.family_in_uk, plans_dependants: f.plans_dependants,
  };
}

/** API field names -> form field names, so server validation messages land on the right input. */
export const FIELD_MAP: Record<string, keyof ProfileForm> = {
  study_level: "level", university_name: "university", course_name: "course", intake_year: "intake_year", intake_month: "intake_month",
  course_length_months: "course_length_months",
};

export async function latestProfile(): Promise<ApiProfile | null> {
  const r = await api<{ data: ApiProfile[] }>("/api/v1/me/application-profiles");
  return r.data[0] ?? null;
}

/** Creates or updates; returns the saved profile. */
export async function saveProfile(f: ProfileForm): Promise<ApiProfile> {
  const r = f.id
    ? await api<{ data: ApiProfile }>(`/api/v1/me/application-profiles/${f.id}`, { method: "PUT", body: toApi(f) })
    : await api<{ data: ApiProfile }>("/api/v1/me/application-profiles", { method: "POST", body: toApi(f) });
  return r.data;
}

/**
 * The engine's view for a session. Name and home country come from the account, not the profile (data minimisation,
 * docs/spec/12 §5.3); home city is no longer collected.
 */
export function engineProfile(f: ProfileForm, user: StudentUser | null): ApplicationProfile {
  const { id: _id, intake_month, intake_year, course_length_months, ...rest } = f;
  const months = course_length_months ?? 0;
  return {
    ...rest,
    full_name: user?.first_name ?? "", home_country: user?.country.name ?? "", home_city: "",
    intake: intake_month && intake_year ? `${MONTHS[intake_month - 1]} ${intake_year}` : "",
    course_length: months ? (months % 12 === 0 ? `${months / 12} year${months === 12 ? "" : "s"}` : `${months} months`) : "",
  };
}
