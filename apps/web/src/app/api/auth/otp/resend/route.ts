import { checkCsrf, core, relay } from "@/lib/server/bff";

export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const body = (await req.json().catch(() => ({}))) as { challenge_id?: unknown; channel?: unknown };
  return relay(await core("auth/otp/resend", { method: "POST", body: { challenge_id: body.challenge_id, channel: body.channel } }));
}
