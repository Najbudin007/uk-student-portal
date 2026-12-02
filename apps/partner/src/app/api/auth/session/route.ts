import { NextResponse } from "next/server";
import { asPartner, ensureCsrfCookie } from "@/lib/server/bff";

export async function GET() {
  await ensureCsrfCookie();
  const r = await asPartner("partner/me");
  const user = r.status === 200 ? (r.json as { data: unknown }).data : null;
  const error = r.status === 403 ? (r.json as { error?: { code: string; message: string } } | null)?.error ?? null : null;
  return NextResponse.json({ user, error }, { headers: { "Cache-Control": "no-store" } });
}
