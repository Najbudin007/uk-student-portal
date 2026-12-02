import { NextResponse } from "next/server";
import { checkCsrf, core, relay, setTokens, type Tokens } from "@/lib/server/bff";

export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const r = await core("partner/auth/mfa", { method: "POST", body: await req.json().catch(() => ({})) });
  const data = (r.json as { data?: { user: unknown; tokens: Tokens } } | null)?.data;
  if (r.status !== 200 || !data) return relay(r);
  await setTokens(data.tokens);   // tokens never reach browser JavaScript
  return NextResponse.json({ user: data.user });
}
