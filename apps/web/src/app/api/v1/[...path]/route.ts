import { NextResponse } from "next/server";
import { CORE_API_URL, asStudent, checkCsrf, core, errorResponse, relay } from "@/lib/server/bff";

/**
 * Proxy from the browser to core-api /api/v1, allow-listed so the BFF can't be used to reach anything else.
 *  - Student routes: sent with the student's access token from the httpOnly cookie.
 *  - Signed recording links (local storage only): streamed through; the signature is the authorisation, as with a
 *    presigned S3 URL, so no session is attached.
 *  - Public content (guide, consultancy logos): no auth.
 */
const STUDENT = [
  /^me(\/[A-Za-z0-9_-]+)*$/,
  /^interview-templates$/,
  /^interviews(\/[A-Za-z0-9_-]+)*$/,
  /^products$/,
  /^orders(\/[A-Za-z0-9_-]+)*$/,
  /^payments\/esewa\/return$/,
  /^universities$/,
  /^university-requests$/,
  /^consultancies\/lookup$/,
];
const RECORDING = /^recordings\/[0-9A-HJKMNP-TV-Z]{26}(\/upload)?$/;
const LOGO = /^consultancies\/[0-9A-HJKMNP-TV-Z]{26}\/logo$/;   // public: a consultancy's logo (D-11)
const PUBLIC = /^public\/guide$/;

export const dynamic = "force-dynamic";

async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const path = (await ctx.params).path.join("/");
  const query = new URL(req.url).search;

  if (RECORDING.test(path)) return recording(req, path, query);
  if (LOGO.test(path) && req.method === "GET") return recording(req, path, query);   // same streaming GET relay, no session
  if (PUBLIC.test(path) && req.method === "GET") return relay(await core(`${path}${query}`));

  const bad = await checkCsrf(req);
  if (bad) return bad;
  if (!STUDENT.some((r) => r.test(path))) return errorResponse(404, "not_found", "Not found.");
  const body = ["POST", "PUT", "PATCH"].includes(req.method) ? await req.json().catch(() => ({})) : undefined;
  const headers: Record<string, string> = {};
  // Sensitive actions carry a fresh re-auth grant (docs/spec/03 §5); orders carry an Idempotency-Key.
  const reauth = req.headers.get("x-reauth-token");
  if (reauth) headers["X-Reauth-Token"] = reauth;
  const idem = req.headers.get("idempotency-key");
  if (idem) headers["Idempotency-Key"] = idem;
  const r = await asStudent(`${path}${query}`, { method: req.method, body, headers });
  return relay(r, path === "me/export" && r.status === 200 ? { "Content-Disposition": 'attachment; filename="interviewready-my-data.json"' } : undefined);
}

/** Stream a signed upload (PUT) or playback (GET, with Range for seeking) to/from core-api. */
async function recording(req: Request, path: string, query: string) {
  if (req.method === "PUT") {
    const bad = await checkCsrf(req);
    if (bad) return bad;
  } else if (req.method !== "GET") {
    return errorResponse(405, "method_not_allowed", "Method not allowed.");
  }
  const headers: Record<string, string> = {};
  for (const h of ["content-type", "content-length", "range"]) {
    const v = req.headers.get(h);
    if (v) headers[h] = v;
  }
  const res = await fetch(`${CORE_API_URL}/${path}${query}`, {
    method: req.method, headers, body: req.method === "PUT" ? req.body : undefined, cache: "no-store",
    // @ts-expect-error -- Node fetch needs duplex for streamed request bodies.
    duplex: "half",
  }).catch(() => null);
  if (!res) return errorResponse(503, "service_unavailable", "We can't reach the server right now. Please try again.");
  const out = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) {
    const v = res.headers.get(h);
    if (v) out.set(h, v);
  }
  return new NextResponse(res.body, { status: res.status, headers: out });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
