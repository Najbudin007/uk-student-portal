import { TODAY } from "./mock/data";
import type { FeePeriod, Skill } from "./mock/types";

/** Money is integer minor units (rule 11); only formatted at the edge. */
export function money(minor: number, currency = "GBP") {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: minor % 100 === 0 ? 0 : 2 }).format(minor / 100);
}

const PERIOD: Record<FeePeriod, string> = { per_year: "/ year", total: "total", per_module: "/ module", one_off: "one-off", per_semester: "/ semester" };
export const periodLabel = (p: FeePeriod) => PERIOD[p];

/** "£17,500 / year · 2027/28" (10 §5 numbers). */
export function moneyWithPeriod(minor: number, period: FeePeriod, academicYear?: string, currency = "GBP") {
  return `${money(minor, currency)} ${PERIOD[period]}${academicYear ? ` · ${academicYear}` : ""}`;
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const intakeLabel = (month: number, year: number, short = false) => `${MONTHS[month - 1]} ${short ? String(year).slice(2) : year}`;

export function dateLong(iso: string) {
  return new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function daysUntil(iso: string) {
  const a = Date.parse(`${TODAY}T00:00:00Z`);
  const b = Date.parse(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return Math.round((b - a) / 86_400_000);
}

export function relativeDays(iso: string) {
  const d = daysUntil(iso);
  if (d < 0) return "passed";
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d < 60) return `in ${d} days`;
  const m = Math.round(d / 30);
  return `in ${m} months`;
}

export function band(n: number) { return n.toFixed(1); }

/** "6.5 (6.0 each)" or "6.5 (6.0 each, writing 6.5)". */
export function ieltsText(overall: number, components?: Record<Skill, number> | null, min?: number) {
  if (!components) return min !== undefined ? `${band(overall)} (${band(min)} each)` : band(overall);
  const vals = Object.values(components);
  const lo = Math.min(...vals);
  const higher = (Object.entries(components) as [Skill, number][]).filter(([, v]) => v > lo);
  return `${band(overall)} (${band(lo)} each${higher.length ? `, ${higher.map(([k, v]) => `${k} ${band(v)}`).join(", ")}` : ""})`;
}

export function pteText(overall: number, components?: Record<Skill, number> | null) {
  if (!components) return String(overall);
  const lo = Math.min(...Object.values(components));
  return `${overall} (${lo} each)`;
}

export function durationText(months: number) {
  if (months % 12 === 0) return `${months / 12} year${months === 12 ? "" : "s"}`;
  return `${months} months`;
}

export const STUDY_MODE_LABEL = { full_time: "Full-time", part_time: "Part-time", distance: "Distance", blended: "Blended" } as const;
export const UNI_TYPE_LABEL = { public: "Public university", private: "Private university", college: "College", other: "Other" } as const;
export const ACCOM_TYPE_LABEL = { university_halls: "University halls", private_halls: "Private halls", shared_house: "Shared house", homestay: "Homestay", studio: "Studio", other: "Other" } as const;
export const SKILLS: Skill[] = ["listening", "reading", "writing", "speaking"];
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
