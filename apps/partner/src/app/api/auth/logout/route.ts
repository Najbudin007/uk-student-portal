import { NextResponse } from "next/server";
import { asPartner, checkCsrf, clearTokens } from "@/lib/server/bff";

export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  await asPartner("partner/auth/logout", { method: "POST" });
  await clearTokens();
  return new NextResponse(null, { status: 204 });
}
