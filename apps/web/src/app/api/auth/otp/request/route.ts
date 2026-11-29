import { checkCsrf, core, relay } from "@/lib/server/bff";

export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const body = (await req.json().catch(() => ({}))) as { phone?: unknown; country_iso2?: unknown; channel?: unknown; captcha_token?: unknown };
  return relay(await core("auth/otp/request", { method: "POST", body: { phone: body.phone, country_iso2: body.country_iso2, channel: body.channel, captcha_token: body.captcha_token } }));
}
