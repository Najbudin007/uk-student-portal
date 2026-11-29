import { NextResponse } from "next/server";
import { checkCsrf, clearSignupToken, core, errorResponse, relay, setSignupToken, setTokens, takeGoogleNonce, type Tokens } from "@/lib/server/bff";

type Result = { data: { is_new_user: true; signup_token: string; signup_expires_in: number; prefill: Record<string, string> } | { is_new_user: false; user: unknown; tokens: Tokens } };

export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const nonce = await takeGoogleNonce();   // single use
  if (!nonce) return errorResponse(400, "google_nonce_mismatch", "Your Google sign-in expired. Please try again.");
  const body = (await req.json().catch(() => ({}))) as { credential?: unknown };
  const r = await core("auth/oauth/google/token", { method: "POST", body: { id_token: body.credential, nonce, device_name: "web" } });
  if (r.status !== 200) return relay(r);
  const d = (r.json as Result).data;
  if (d.is_new_user) {
    await setSignupToken(d.signup_token, d.signup_expires_in);
    return NextResponse.json({ is_new_user: true, prefill: d.prefill });
  }
  await clearSignupToken();
  await setTokens(d.tokens);
  return NextResponse.json({ is_new_user: false, user: d.user });
}
