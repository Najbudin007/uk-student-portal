import { NextResponse } from "next/server";
import { checkCsrf, requireStudent } from "@/lib/server/bff";
import { interviewType, planInterview } from "@/lib/interview/engine";
import { personalisePlan } from "@/lib/interview/server/claude";
import { PlanRequest } from "@/lib/interview/server/schemas";

export const dynamic = "force-dynamic";

/** Builds the question plan: bank questions drawn and ordered by destination config, then personalised by Claude. */
export async function POST(req: Request) {
  // Only signed-in students may run an interview (and spend AI credits).
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const auth = await requireStudent();
  if (!auth.ok) return auth.response;
  const parsed = PlanRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues.slice(0, 5) }, { status: 422 });
  const { type, profile, seed, personalise } = parsed.data;
  const base = planInterview(type, profile, seed);
  if (!personalise) return NextResponse.json({ plan: base, engine: "local" });
  const ai = await personalisePlan(interviewType(type), profile, base);
  return NextResponse.json({ plan: ai ?? base, engine: ai ? "claude" : "local" });
}
