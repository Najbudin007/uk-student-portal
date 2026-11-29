import { asStudent, checkCsrf, errorResponse, relay, takeGoogleNonce } from "@/lib/server/bff";

/** Signed-in student: confirm it's them with Google (core-api me/reauth/google). The nonce cookie only reaches /api/auth. */
export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const nonce = await takeGoogleNonce();
  if (!nonce) return errorResponse(400, "google_nonce_mismatch", "Your Google sign-in expired. Please try again.");
  const body = (await req.json().catch(() => ({}))) as { credential?: unknown };
  return relay(await asStudent("me/reauth/google", { method: "POST", body: { id_token: body.credential, nonce } }));
}
