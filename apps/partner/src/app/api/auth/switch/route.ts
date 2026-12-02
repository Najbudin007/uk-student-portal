import { NextResponse } from "next/server";
import { asPartner, checkCsrf, relay, setTokens, type Tokens } from "@/lib/server/bff";

/** Act for another consultancy: core-api issues a new token family bound to it. */
export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const r = await asPartner("partner/auth/switch", { method: "POST", body: await req.json().catch(() => ({})) });
  const tokens = (r.json as { data?: { tokens?: Tokens } } | null)?.data?.tokens;
  if (r.status !== 200 || !tokens) return relay(r);
  await setTokens(tokens);
  return new NextResponse(null, { status: 204 });
}
