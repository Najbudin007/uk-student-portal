"use client";
/**
 * Browser-side client for the BFF (src/app/api). Same-origin only; tokens stay in httpOnly cookies.
 * Every mutation carries the double-submit CSRF header.
 */
import type { StudentUser } from "./mock/types";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: Record<string, unknown> = {}) { super(message); }
  /** First validation message per field, for forms. */
  fieldErrors(): Record<string, string> {
    return Object.fromEntries(Object.entries(this.details).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, String((v as unknown[])[0])]));
  }
}

const csrf = () => document.cookie.split("; ").find((c) => c.startsWith("ir_csrf="))?.slice(8) ?? "";

/** The student as the API returns it (core-api UserResource). */
export interface ApiUser {
  id: string; type: string; first_name: string; last_name: string; email: string | null; phone_masked: string | null;
  country: { iso2: string; name: string } | null; timezone: string; marketing_opt_in: boolean; sign_in_methods: ("phone" | "google")[]; created_at: string;
}

/** The prototype screens use StudentUser; Phase 2 fields (scores, preferences) stay empty until those features exist. */
export function toStudentUser(u: ApiUser): StudentUser {
  return {
    id: u.id, first_name: u.first_name, last_name: u.last_name, phone_masked: u.phone_masked ?? "", email: u.email,
    country: u.country ?? { iso2: "NP", name: "Nepal" }, timezone: u.timezone, sign_in_methods: u.sign_in_methods, test_scores: [],
    preferences: { subjects: [], degree_level: null, budget_tuition_max_minor: null, intake_month: null, intake_year: null, cities: [], qualification: null },
  };
}

export async function getSession(): Promise<ApiUser | null> {
  const r = await fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" });
  if (!r.ok) throw new ApiError(r.status, "unavailable", "We can't reach the server right now. Please try again.");
  return ((await r.json()) as { user: ApiUser | null }).user;
}

/** Call a BFF route. Throws ApiError with the server's code and message. */
export async function api<T>(url: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}, retried = false): Promise<T> {
  const method = init.method ?? "GET";
  if (method !== "GET" && !csrf()) await getSession().catch(() => null);   // obtains the CSRF cookie
  const r = await fetch(url, {
    method, credentials: "same-origin", cache: "no-store",
    headers: { Accept: "application/json", ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(method !== "GET" ? { "x-csrf-token": csrf() } : {}), ...(init.headers ?? {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  }).catch(() => null);
  if (!r) throw new ApiError(0, "network", "You seem to be offline. Check your connection and try again.");
  if (r.status === 204) return undefined as T;
  const json = await r.json().catch(() => null);
  if (!r.ok) {
    const e = (json as { error?: { code: string; message: string; details?: Record<string, unknown> } } | null)?.error;
    if (e?.code === "csrf_failed" && !retried) { await getSession().catch(() => null); return api<T>(url, init, true); }
    throw new ApiError(r.status, e?.code ?? "server_error", e?.message ?? "Something went wrong. Please try again.", e?.details ?? {});
  }
  return json as T;
}
