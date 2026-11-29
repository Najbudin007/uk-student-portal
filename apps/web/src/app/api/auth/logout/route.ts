import { NextResponse } from "next/server";
import { asStudent, checkCsrf, clearTokens } from "@/lib/server/bff";

export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const b = (await req.json().catch(() => ({}))) as { all_devices?: boolean };
  await asStudent("auth/logout", { method: "POST", body: { all_devices: !!b.all_devices } });
  await clearTokens();   // always sign out locally, even if the server call failed
  return new NextResponse(null, { status: 204 });
}
