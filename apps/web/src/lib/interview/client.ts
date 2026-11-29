"use client";
/** Browser calls to the interview routes. Network failures fall back to the local engine so a session is never lost. */
import type { ApplicationProfile, Engine, Exchange, InterviewReport, InterviewTypeCode, PlannedQuestion, RedFlag, SessionConfig } from "./types";
import { interviewType, localEvaluate, localFollowUp, planInterview } from "./engine";

async function post<T>(url: string, body: unknown, timeoutMs: number): Promise<T | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const csrf = document.cookie.split("; ").find((c) => c.startsWith("ir_csrf="))?.slice(8) ?? "";
    const res = await fetch(url, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", "x-csrf-token": csrf }, body: JSON.stringify(body), signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch { return null; } finally { clearTimeout(t); }
}

export async function fetchEngineStatus(): Promise<{ engine: Engine; model: string | null }> {
  try { const r = await fetch("/api/interview/status", { cache: "no-store" }); if (r.ok) return await r.json(); } catch { /* offline */ }
  return { engine: "local", model: null };
}

export async function fetchPlan(type: InterviewTypeCode, profile: ApplicationProfile, seed: string) {
  const r = await post<{ plan: PlannedQuestion[]; engine: Engine }>("/api/interview/plan", { type, profile, seed, personalise: true }, 50_000);
  return r ?? { plan: planInterview(type, profile, seed), engine: "local" as Engine };
}

export async function fetchTurn(type: InterviewTypeCode, profile: ApplicationProfile, history: Exchange[], latest: Exchange, followUpsUsed: number) {
  const r = await post<{ follow_up: string | null; flags: Omit<RedFlag, "exchange_index">[]; engine: Engine }>("/api/interview/turn", { type, profile, history, latest, follow_ups_used: followUpsUsed }, 35_000);
  if (r) return r;
  const t = interviewType(type);
  return { ...localFollowUp(profile, latest, history, followUpsUsed, t.format === "live" ? t.max_follow_ups : 0), engine: "local" as Engine };
}

export async function fetchEvaluation(config: SessionConfig, exchanges: Exchange[], leftWindow: number): Promise<InterviewReport> {
  const r = await post<{ report: InterviewReport }>("/api/interview/evaluate", { config, exchanges, left_window: leftWindow }, 150_000);
  return r?.report ?? localEvaluate(config, exchanges, leftWindow);
}
