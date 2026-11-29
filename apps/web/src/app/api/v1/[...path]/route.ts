import { asStudent, checkCsrf, errorResponse, relay } from "@/lib/server/bff";

/**
 * Proxy for the signed-in student's own resources: /api/v1/me/** -> core-api /api/v1/me/**.
 * Allow-listed so the browser can't use the BFF to reach anything else.
 */
const ALLOWED = /^me(\/[A-Za-z0-9_-]+)*$/;

async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const path = (await ctx.params).path.join("/");
  if (!ALLOWED.test(path)) return errorResponse(404, "not_found", "Not found.");
  const query = new URL(req.url).search;
  const body = ["POST", "PUT", "PATCH"].includes(req.method) ? await req.json().catch(() => ({})) : undefined;
  // Sensitive actions carry a fresh re-auth grant (docs/spec/03 §5).
  const reauth = req.headers.get("x-reauth-token");
  const r = await asStudent(`${path}${query}`, { method: req.method, body, headers: reauth ? { "X-Reauth-Token": reauth } : undefined });
  return relay(r, path === "me/export" && r.status === 200 ? { "Content-Disposition": 'attachment; filename="interviewready-my-data.json"' } : undefined);
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
