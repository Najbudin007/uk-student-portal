/**
 * Backend-for-frontend helpers (docs/spec/03 §5, §6). SERVER ONLY: imported by route handlers under app/api.
 *
 * - Tokens never reach browser JavaScript: the access token (15 min) and refresh token (30 days) live in httpOnly
 *   cookies. The refresh cookie is only sent to /api/auth.
 * - Every state-changing request needs the double-submit CSRF token (cookie `ir_csrf` + header `x-csrf-token`) and a
 *   same-origin Origin header when the browser sends one.
 * - core-api sees the student's IP through X-Forwarded-For, so its per-IP limits apply per student, not per BFF.
 */
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { randomBytes, timingSafeEqual } from "node:crypto";

export const CORE_API_URL = (process.env.CORE_API_URL || "http://127.0.0.1:8080/api/v1").replace(/\/$/, "");

const ACCESS = "ir_at";
const REFRESH = "ir_rt";
const SIGNUP = "ir_signup";
export const CSRF_COOKIE = "ir_csrf";
export const CSRF_HEADER = "x-csrf-token";
const secure = process.env.NODE_ENV === "production";

export interface Tokens { access_token: string; access_expires_at: string; refresh_token: string; refresh_expires_at: string }
export interface ApiErrorBody { error: { code: string; message: string; details?: Record<string, unknown>; trace_id?: string } }

export function errorResponse(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
  return NextResponse.json({ error: { code, message, details } } satisfies ApiErrorBody, { status });
}

/** Call core-api from the server. Never throws on HTTP errors; returns status + parsed JSON. */
export async function core(path: string, init: { method?: string; body?: unknown; token?: string | null; headers?: Record<string, string> } = {}) {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "";
  const res = await fetch(`${CORE_API_URL}/${path.replace(/^\//, "")}`, {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/json",
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      ...(forwarded ? { "X-Forwarded-For": forwarded } : {}),
      "User-Agent": h.get("user-agent") ?? "interviewready-web",
      ...(init.headers ?? {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  }).catch(() => null);
  if (!res) return { status: 503, json: { error: { code: "service_unavailable", message: "We can't reach the server right now. Please try again." } } as unknown };
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { status: res.status, json };
}

export async function setTokens(t: Tokens) {
  const c = await cookies();
  c.set(ACCESS, t.access_token, { httpOnly: true, secure, sameSite: "lax", path: "/", expires: new Date(t.access_expires_at) });
  c.set(REFRESH, t.refresh_token, { httpOnly: true, secure, sameSite: "lax", path: "/api", expires: new Date(t.refresh_expires_at) });
}

export async function clearTokens() {
  const c = await cookies();
  c.delete({ name: ACCESS, path: "/" });
  c.delete({ name: REFRESH, path: "/api" });
}

export async function setSignupToken(token: string, seconds: number) {
  (await cookies()).set(SIGNUP, token, { httpOnly: true, secure, sameSite: "lax", path: "/api/auth", maxAge: seconds });
}
export async function signupToken() { return (await cookies()).get(SIGNUP)?.value ?? null; }
export async function clearSignupToken() { (await cookies()).delete({ name: SIGNUP, path: "/api/auth" }); }

/** Make sure the browser has a CSRF token cookie (readable by JS by design: that is the double-submit pattern). */
export async function ensureCsrfCookie() {
  const c = await cookies();
  if (!c.get(CSRF_COOKIE)) c.set(CSRF_COOKIE, randomBytes(24).toString("base64url"), { httpOnly: false, secure, sameSite: "lax", path: "/" });
}

/** Rejects cross-site or token-less mutations. Returns an error response, or null when the request is fine. */
export async function checkCsrf(req: Request): Promise<NextResponse | null> {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return null;
  const origin = req.headers.get("origin");
  if (origin) {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    try { if (new URL(origin).host !== host) return errorResponse(403, "forbidden", "Cross-site request blocked."); }
    catch { return errorResponse(403, "forbidden", "Cross-site request blocked."); }
  }
  const cookie = (await cookies()).get(CSRF_COOKIE)?.value ?? "";
  const header = req.headers.get(CSRF_HEADER) ?? "";
  const ok = cookie.length > 0 && cookie.length === header.length && timingSafeEqual(Buffer.from(cookie), Buffer.from(header));
  return ok ? null : errorResponse(403, "csrf_failed", "Your session expired. Please refresh the page and try again.");
}

/**
 * Call core-api as the signed-in student. Uses the access cookie; if it is missing or rejected, rotates the refresh
 * token once and retries. Returns null status 401 when there is no valid session.
 */
export async function asStudent(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const c = await cookies();
  let token = c.get(ACCESS)?.value ?? null;
  if (token) {
    const first = await core(path, { ...init, token });
    if (first.status !== 401) return first;
  }
  token = await refresh();
  if (!token) return { status: 401, json: { error: { code: "unauthenticated", message: "Please sign in." } } as unknown };
  return core(path, { ...init, token });
}

/** Rotate the refresh token. Returns the new access token, or null (and clears cookies) when the session is over. */
export async function refresh(): Promise<string | null> {
  const rt = (await cookies()).get(REFRESH)?.value;
  if (!rt) return null;
  const r = await core("auth/refresh", { method: "POST", body: { refresh_token: rt } });
  const tokens = (r.json as { data?: { tokens?: Tokens } } | null)?.data?.tokens;
  if (r.status !== 200 || !tokens) {
    await clearTokens();
    return null;
  }
  await setTokens(tokens);
  return tokens.access_token;
}

/** Pass a core-api result through to the browser unchanged (status + body). */
export function relay(r: { status: number; json: unknown }, headers?: Record<string, string>) {
  if (r.status === 204) return new NextResponse(null, { status: 204 });
  return NextResponse.json(r.json ?? {}, { status: r.status, headers });
}

/** Reads and clears the one-time Google nonce set by /api/auth/google/start. */
export async function takeGoogleNonce(): Promise<string | null> {
  const jar = await cookies();
  const nonce = jar.get("ir_gnonce")?.value ?? null;
  jar.delete({ name: "ir_gnonce", path: "/api/auth" });
  return nonce;
}

/** For server routes that only signed-in students may use (e.g. the AI interview routes). */
export async function requireStudent(): Promise<{ ok: true; user: { id: string; first_name: string } } | { ok: false; response: NextResponse }> {
  const r = await asStudent("me");
  const user = (r.json as { data?: { id: string; first_name: string } } | null)?.data;
  if (r.status === 200 && user) return { ok: true, user };
  return { ok: false, response: errorResponse(401, "unauthenticated", "Please sign in to take a mock interview.") };
}
