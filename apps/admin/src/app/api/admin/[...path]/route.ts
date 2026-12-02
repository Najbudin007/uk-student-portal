import { asStaff, checkCsrf, errorResponse, relay } from "@/lib/server/bff";

/** Allow-listed proxy to core-api /api/v1/admin/**. Permissions are enforced by core-api per route. */
const ALLOWED = /^(reviews|sessions|calibration|content|students|patterns|tenants|revenue)(\/[A-Za-z0-9_-]+)*$/;

async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const path = (await ctx.params).path.join("/");
  if (!ALLOWED.test(path)) return errorResponse(404, "not_found", "Not found.");
  const body = ["POST", "PUT", "PATCH"].includes(req.method) ? await req.json().catch(() => ({})) : undefined;
  return relay(await asStaff(`admin/${path}${new URL(req.url).search}`, { method: req.method, body }));
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
