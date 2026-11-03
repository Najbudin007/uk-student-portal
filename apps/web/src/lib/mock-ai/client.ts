"use client";
/**
 * Mock AI runtime. Every mock "agent" returns the same JSON shape the real ai-service will
 * (docs/spec/06 §2, 07 §1–2), with simulated latency, and passes through the same guardrails:
 *  - outcome-guarantee filter (06 §5, rule 6)
 *  - entity validator: names/ids must map to the supplied candidate set (rule 2)
 * Swap these functions for real API calls later; the UI does not change.
 */
import * as React from "react";

export const MOCK_MODEL = "mock-llm-v0";
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const jitter = (base: number) => base + Math.floor(Math.random() * base * 0.6);

const BANNED = [/\byou will (be admitted|get (in|an offer|a visa|the visa))\b/i, /\bguaranteed?\b/i, /\b100% (chance|visa|success)\b/i, /\bsure to get\b/i, /\bdefinitely (get|be accepted)\b/i];

export interface GuardrailResult { text: string; hit: boolean; replaced: boolean }

/** Regenerate-once-then-replace behaviour is simulated as a direct deterministic replacement. */
export function outcomeGuardrail(text: string, fallback = "This is guidance only and not an admission or visa decision."): GuardrailResult {
  const hit = BANNED.some((r) => r.test(text));
  return hit ? { text: fallback, hit, replaced: true } : { text, hit, replaced: false };
}

export function validateEntities<T extends { id: string }>(candidateIds: Set<string>, items: T[]) {
  const kept = items.filter((i) => candidateIds.has(i.id));
  const discarded = items.filter((i) => !candidateIds.has(i.id));
  return { kept, discarded };
}

export interface RecommendationLog {
  log_id: string; scope: "university_match" | "consultancy" | "course_guidance";
  model: string; prompt_version: string; created_at: string;
  input_snapshot: Record<string, unknown>; candidate_count: number;
  rule_ids: string[]; discarded_entities: string[]; guardrail_hits: number;
}

const LOGS: RecommendationLog[] = [];
export function writeLog(l: Omit<RecommendationLog, "log_id" | "created_at" | "model">): RecommendationLog {
  const log = { ...l, model: MOCK_MODEL, log_id: `rl_${Math.random().toString(36).slice(2, 10)}`, created_at: new Date().toISOString() };
  LOGS.unshift(log);
  return log;
}
export const recentLogs = () => LOGS.slice(0, 20);

/** Tiny async hook for mock calls (stand-in for TanStack Query). */
export function useMockAI<T>(fn: () => Promise<T>, deps: React.DependencyList) {
  const [state, setState] = React.useState<{ data: T | null; loading: boolean; error: Error | null }>({ data: null, loading: true, error: null });
  const [nonce, setNonce] = React.useState(0);
  React.useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    fn().then((data) => live && setState({ data, loading: false, error: null })).catch((error) => live && setState({ data: null, loading: false, error }));
    return () => { live = false; };
  }, [...deps, nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, refresh: () => setNonce((n) => n + 1) };
}

/** Simulates token streaming for interviewer / feedback text. */
export async function* streamText(text: string, wordsPerTick = 2, tickMs = 45) {
  const words = text.split(/(\s+)/);
  for (let i = 0; i < words.length; i += wordsPerTick * 2) {
    yield words.slice(0, i + wordsPerTick * 2).join("");
    await sleep(tickMs);
  }
}
