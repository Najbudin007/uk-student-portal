import type { StudentUser } from "./mock/types";

/** GET /api/v1/me/profile/completeness → {pct, missing:[{field, unlocks}]} (06 §1). */
export function completeness(u: StudentUser) {
  const checks = [
    { ok: !!u.first_name && !!u.last_name, field: "Name", unlocks: "", href: "/account" },
    { ok: !!u.country.iso2, field: "Country", unlocks: "country-specific entry requirements", href: "/account" },
    { ok: u.test_scores.length > 0, field: "English test score", unlocks: "see which courses you meet English requirements for", href: "/account#scores" },
    { ok: !!u.preferences.qualification, field: "Qualification and grade", unlocks: "check academic requirements for your country", href: "/profile" },
    { ok: u.preferences.budget_tuition_max_minor !== null, field: "Tuition budget", unlocks: "filter out courses you can't afford", href: "/profile" },
    { ok: u.preferences.subjects.length > 0 && !!u.preferences.degree_level, field: "Study preferences", unlocks: "get course matches", href: "/profile" },
    { ok: !!u.preferences.intake_month, field: "Target intake", unlocks: "deadline reminders for your start date", href: "/profile" },
  ];
  return { pct: Math.round((checks.filter((c) => c.ok).length / checks.length) * 100), missing: checks.filter((c) => !c.ok) };
}
