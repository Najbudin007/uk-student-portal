import { NextResponse } from "next/server";
import { asStudent, ensureCsrfCookie } from "@/lib/server/bff";

/** The signed-in student, or { user: null }. Also hands out the CSRF cookie the browser needs for mutations. */
export async function GET() {
  await ensureCsrfCookie();
  const r = await asStudent("me");
  const user = r.status === 200 ? (r.json as { data: unknown }).data : null;
  if (r.status !== 200 && r.status !== 401) return NextResponse.json({ user: null, error: "unavailable" }, { status: 503 });
  return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
}
