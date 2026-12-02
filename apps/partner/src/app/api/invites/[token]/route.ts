import { checkCsrf, core, errorResponse, relay } from "@/lib/server/bff";

/** Team invite lookup (GET) and acceptance (POST). The token comes from the emailed link. */
async function handle(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!/^[A-Za-z0-9]{20,100}$/.test(token)) return errorResponse(404, "not_found", "Not found.");
  if (req.method === "GET") return relay(await core(`partner/invites/${token}`));
  const bad = await checkCsrf(req);
  if (bad) return bad;
  return relay(await core(`partner/invites/${token}/accept`, { method: "POST", body: await req.json().catch(() => ({})) }));
}

export { handle as GET, handle as POST };
