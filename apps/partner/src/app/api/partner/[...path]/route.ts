import { asPartner, checkCsrf, errorResponse, relay } from "@/lib/server/bff";

/** Allow-listed proxy to core-api /api/v1/partner/**. Roles and tenant scope are enforced by core-api. */
const ALLOWED = /^(dashboard|students|notes|team|student-invite|branding)(\/[A-Za-z0-9_-]+)*$/;

async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const path = (await ctx.params).path.join("/");
  if (!ALLOWED.test(path)) return errorResponse(404, "not_found", "Not found.");
  const body = ["POST", "PUT", "PATCH"].includes(req.method) ? await req.json().catch(() => ({})) : undefined;
  return relay(await asPartner(`partner/${path}${new URL(req.url).search}`, { method: req.method, body }));
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
