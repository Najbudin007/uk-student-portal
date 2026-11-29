import { NextResponse } from "next/server";
import { checkCsrf, clearSignupToken, core, relay, setSignupToken, setTokens, type Tokens } from "@/lib/server/bff";

type Verified = { data: { is_new_user: true; signup_token: string; signup_expires_in: number } | { is_new_user: false; user: unknown; tokens: Tokens } };

/** Tokens and the sign-up token go into httpOnly cookies; the browser only learns whether the student is new. */
export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const body = (await req.json().catch(() => ({}))) as { challenge_id?: unknown; code?: unknown };
  const r = await core("auth/otp/verify", { method: "POST", body: { challenge_id: body.challenge_id, code: body.code, device_name: "web" } });
  if (r.status !== 200) return relay(r);
  const d = (r.json as Verified).data;
  if (d.is_new_user) {
    await setSignupToken(d.signup_token, d.signup_expires_in);
    return NextResponse.json({ is_new_user: true });
  }
  await clearSignupToken();
  await setTokens(d.tokens);
  return NextResponse.json({ is_new_user: false, user: d.user });
}
