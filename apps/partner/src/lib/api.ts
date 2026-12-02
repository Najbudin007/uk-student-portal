"use client";
/** Browser client for the consultancy portal BFF. Every mutation carries the CSRF header. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: Record<string, unknown> = {}) { super(message); }
}
export type Role = "consultancy_owner" | "consultancy_counsellor" | "consultancy_viewer";
export interface Me {
  id: string; email: string; first_name: string; last_name: string; role: Role; role_label: string; member_id: string;
  consultancy: { id: string; name: string; logo_url: string | null };
  memberships: { consultancy_id: string; name: string; role: Role }[];
}
export type Session = { user: Me | null; error: { code: string; message: string } | null };

const csrf = () => document.cookie.split("; ").find((c) => c.startsWith("irp_csrf="))?.slice(9) ?? "";

export async function getSession(): Promise<Session> {
  const r = await fetch("/api/auth/session", { cache: "no-store" });
  return r.ok ? ((await r.json()) as Session) : { user: null, error: null };
}

const PUBLIC = ["/login", "/accept-invite"];

export async function api<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? "GET";
  if (method !== "GET" && !csrf()) await getSession();
  const r = await fetch(url, {
    method, cache: "no-store", credentials: "same-origin",
    headers: { Accept: "application/json", ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(method !== "GET" ? { "x-csrf-token": csrf() } : {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  }).catch(() => null);
  if (!r) throw new ApiError(0, "network", "You seem to be offline.");
  if (r.status === 204) return undefined as T;
  const json = await r.json().catch(() => null);
  if (!r.ok) {
    const e = (json as { error?: { code: string; message: string; details?: Record<string, unknown> } } | null)?.error;
    if (r.status === 401 && typeof window !== "undefined" && !PUBLIC.some((p) => location.pathname.startsWith(p))) location.assign("/login");
    throw new ApiError(r.status, e?.code ?? "server_error", e?.message ?? "Something went wrong.", e?.details ?? {});
  }
  return json as T;
}

export const partner = <T,>(path: string, init: { method?: string; body?: unknown } = {}) => api<T>(`/api/partner/${path}`, init);
