import { checkCsrf, core, relay } from "@/lib/server/bff";

export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  return relay(await core("partner/auth/login", { method: "POST", body: await req.json().catch(() => ({})) }));
}
