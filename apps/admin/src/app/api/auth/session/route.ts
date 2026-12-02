import { NextResponse } from "next/server";
import { asStaff, ensureCsrfCookie } from "@/lib/server/bff";

export async function GET() {
  await ensureCsrfCookie();
  const r = await asStaff("admin/me");
  const user = r.status === 200 ? (r.json as { data: unknown }).data : null;
  return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
}
