/**
 * Consultancy portal BFF (docs/spec/11 §2): partner tokens live in httpOnly cookies scoped to this app; every mutation needs the
 * double-submit CSRF token. SERVER ONLY.
 */
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { randomBytes, timingSafeEqual } from "node:crypto";

export const CORE_API_URL = (process.env.CORE_API_URL || "http://127.0.0.1:8080/api/v1").replace(/\/$/, "");
const ACCESS = "irp_at";
const REFRESH = "irp_rt";
export const CSRF_COOKIE = "irp_csrf";
const secure = process.env.NODE_ENV === "production";

export interface Tokens { access_token: string; access_expires_at: string; refresh_token: string; refresh_expires_at: string }

export function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message, details: {} } }, { status });
}

export async function core(path: string, init: { method?: string; body?: unknown; token?: string | null } = {}) {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "";
  const res = await fetch(`${CORE_API_URL}/${path.replace(/^\//, "")}`, {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/json",
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      ...(forwarded ? { "X-Forwarded-For": forwarded } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  }).catch(() => null);
  if (!res) return { status: 503, json: { error: { code: "service_unavailable", message: "We can't reach the server right now." } } as unknown };
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { status: res.status, json };
}

export async function setTokens(t: Tokens) {
  const c = await cookies();
  c.set(ACCESS, t.access_token, { httpOnly: true, secure, sameSite: "strict", path: "/", expires: new Date(t.access_expires_at) });
  c.set(REFRESH, t.refresh_token, { httpOnly: true, secure, sameSite: "strict", path: "/api", expires: new Date(t.refresh_expires_at) });
}

export async function clearTokens() {
  const c = await cookies();
  c.delete({ name: ACCESS, path: "/" });
  c.delete({ name: REFRESH, path: "/api" });
}

export async function ensureCsrfCookie() {
  const c = await cookies();
  if (!c.get(CSRF_COOKIE)) c.set(CSRF_COOKIE, randomBytes(24).toString("base64url"), { httpOnly: false, secure, sameSite: "strict", path: "/" });
}

export async function checkCsrf(req: Request): Promise<NextResponse | null> {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return null;
  const origin = req.headers.get("origin");
  if (origin) {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    try { if (new URL(origin).host !== host) return errorResponse(403, "forbidden", "Cross-site request blocked."); }
    catch { return errorResponse(403, "forbidden", "Cross-site request blocked."); }
  }
  const cookie = (await cookies()).get(CSRF_COOKIE)?.value ?? "";
  const header = req.headers.get("x-csrf-token") ?? "";
  const ok = cookie.length > 0 && cookie.length === header.length && timingSafeEqual(Buffer.from(cookie), Buffer.from(header));
  return ok ? null : errorResponse(403, "csrf_failed", "Your session expired. Refresh the page and try again.");
}

/** Call core-api as the signed-in consultancy user, rotating the refresh token once if the access token expired. */
export async function asPartner(path: string, init: { method?: string; body?: unknown } = {}) {
  const c = await cookies();
  let token = c.get(ACCESS)?.value ?? null;
  if (token) {
    const first = await core(path, { ...init, token });
    if (first.status !== 401) return first;
  }
  const rt = c.get(REFRESH)?.value;
  if (!rt) return { status: 401, json: { error: { code: "unauthenticated", message: "Please sign in." } } as unknown };
  const r = await core("auth/refresh", { method: "POST", body: { refresh_token: rt } });
  const tokens = (r.json as { data?: { tokens?: Tokens } } | null)?.data?.tokens;
  if (r.status !== 200 || !tokens) { await clearTokens(); return { status: 401, json: { error: { code: "unauthenticated", message: "Please sign in." } } as unknown }; }
  await setTokens(tokens);
  token = tokens.access_token;
  return core(path, { ...init, token });
}

export function relay(r: { status: number; json: unknown }) {
  if (r.status === 204) return new NextResponse(null, { status: 204 });
  return NextResponse.json(r.json ?? {}, { status: r.status });
}
