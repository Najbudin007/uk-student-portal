import { NextResponse } from "next/server";
import { checkCsrf, requireStudent } from "@/lib/server/bff";
import { analyseAnswer, interviewType, localFollowUp } from "@/lib/interview/engine";
import { interviewerTurn } from "@/lib/interview/server/claude";
import { TurnRequest } from "@/lib/interview/server/schemas";

export const dynamic = "force-dynamic";

/**
 * Live-format interviewer turn: after each answer, decide on a follow-up and record red flags.
 * Deterministic checks always run and are passed to Claude as hints; if Claude is unavailable they drive the follow-up.
 */
export async function POST(req: Request) {
  // Only signed-in students may run an interview (and spend AI credits).
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const auth = await requireStudent();
  if (!auth.ok) return auth.response;
  const parsed = TurnRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues.slice(0, 5) }, { status: 422 });
  const { type, profile, history, latest, follow_ups_used } = parsed.data;
  const t = interviewType(type);
  const hints = analyseAnswer(profile, latest, history).flags.map((f) => `[${f.severity}] ${f.text}`);
  const ai = t.format === "live" ? await interviewerTurn({ t, p: profile, history, latest, followUpsUsed: follow_ups_used, hints }) : null;
  if (ai) return NextResponse.json({ ...ai, engine: "claude" });
  const local = localFollowUp(profile, latest, history, follow_ups_used, t.format === "live" ? t.max_follow_ups : 0);
  return NextResponse.json({ ...local, engine: "local" });
}
