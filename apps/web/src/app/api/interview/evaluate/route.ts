import { NextResponse } from "next/server";
import { checkCsrf, requireStudent } from "@/lib/server/bff";
import { analyseAnswer, buildPrepPlan, deliveryMetrics, interviewType, localEvaluate, overallFrom, scoreToReadiness } from "@/lib/interview/engine";
import { MODEL, evaluateInterview } from "@/lib/interview/server/claude";
import { EvaluateRequest } from "@/lib/interview/server/schemas";
import type { InterviewReport, RedFlag } from "@/lib/interview/types";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Rubric evaluation (07 §1.4): Claude scores against uk_credibility_v1 with structured output; deterministic metrics,
 * the weighted overall and the readiness verdict are computed here in code so they are reproducible.
 */
export async function POST(req: Request) {
  // Only signed-in students may run an interview (and spend AI credits).
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const auth = await requireStudent();
  if (!auth.ok) return auth.response;
  const parsed = EvaluateRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues.slice(0, 5) }, { status: 422 });
  const { config, exchanges, left_window } = parsed.data;
  const t = interviewType(config.type);
  const p = config.profile;

  const deterministic: RedFlag[] = [];
  exchanges.forEach((e, i) => analyseAnswer(p, e, exchanges.slice(0, i)).flags.forEach((f) => deterministic.push({ ...f, exchange_index: e.index })));
  const delivery = deliveryMetrics(exchanges, config.answer_mode, left_window);
  const deliveryText = `answered ${delivery.answered}/${delivery.total}; avg ${delivery.avg_words} words; ${delivery.words_per_minute ?? "n/a"} wpm; ${delivery.filler_per_100} fillers per 100 words; ${delivery.timed_out} cut off at time limit; ${delivery.very_short} very short; left the interview window ${left_window} times; answer mode ${config.answer_mode}`;

  const ai = await evaluateInterview({ t, p, exchanges, deterministic, delivery: deliveryText });
  if (!ai) return NextResponse.json({ report: localEvaluate(config, exchanges, left_window) });

  // Deterministic high-severity flags are kept even if the model missed them (07 §1.7 #2: seeded contradictions must be flagged).
  const flags = [...ai.red_flags];
  for (const f of deterministic) if (f.severity === "high" && !flags.some((g) => g.exchange_index === f.exchange_index && g.severity === "high")) flags.push(f);
  flags.sort((a, b) => a.exchange_index - b.exchange_index);

  const overall = overallFrom(ai.criteria);
  const perQ = exchanges.map((e) => ai.per_question.find((q) => q.exchange_index === e.index) ?? { exchange_index: e.index, score: 0, verdict: "weak" as const, feedback: "No feedback generated for this answer.", better_answer: "" });
  const report: InterviewReport = {
    session_id: config.id,
    readiness: scoreToReadiness(overall, flags, delivery.answered, exchanges.length),
    overall,
    summary: ai.summary,
    criteria: ai.criteria,
    red_flags: flags,
    strengths: ai.strengths,
    improvements: ai.improvements,
    per_question: perQ,
    delivery,
    prep_plan: ai.prep_plan.length ? ai.prep_plan : buildPrepPlan(p, [...ai.criteria].sort((a, b) => a.score - b.score).slice(0, 3).map((c) => c.key), flags),
    engine: "claude",
    model: MODEL,
    created_at: new Date().toISOString(),
  };
  return NextResponse.json({ report });
}
