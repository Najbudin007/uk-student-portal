import { NextResponse } from "next/server";
import { checkCsrf, clearSignupToken, core, errorResponse, relay, setTokens, signupToken as readSignupToken, type Tokens } from "@/lib/server/bff";

export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const signupToken = await readSignupToken();
  if (!signupToken) return errorResponse(401, "signup_expired", "Your sign-up session has expired. Please verify your number again.");
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const r = await core("auth/signup/complete", { method: "POST", body: {
    signup_token: signupToken, first_name: b.first_name, last_name: b.last_name, country_iso2: b.country_iso2, email: b.email || null,
    accept_terms: b.accept_terms, accept_ai_processing: b.accept_ai_processing, marketing_opt_in: !!b.marketing_opt_in, device_name: "web",
  } });
  if (r.status !== 201) {
    if (r.status === 401 || r.status === 409) await clearSignupToken();
    return relay(r);
  }
  const d = (r.json as { data: { user: unknown; tokens: Tokens } }).data;
  await clearSignupToken();
  await setTokens(d.tokens);
  return NextResponse.json({ user: d.user }, { status: 201 });
}
