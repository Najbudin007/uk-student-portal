/** Public content from core-api, fetched on the server (guide, landing). SERVER ONLY. */
import { CORE_API_URL } from "./bff";

export interface GuideQuestion { text: string; study_level: string | null; source: { label: string; url: string | null } | null }
export interface GuideTopic { topic: string; label: string; questions: GuideQuestion[] }
export interface GuideType { code: "uk_pre_cas" | "uk_ukvi"; name: string; run_by: string; description: string; topics: GuideTopic[] }
export interface Guide {
  interview_types: GuideType[];
  rubric: { code: string; version: number; criteria: { key: string; label: string; weight: number; measures: string }[] } | null;
  tips: { text: string; is_highlighted: boolean; source: { publisher: string; url: string | null } | null }[] }

export async function getGuide(): Promise<Guide | null> {
  try {
    const r = await fetch(`${CORE_API_URL}/public/guide`, { headers: { Accept: "application/json" }, next: { revalidate: 300 } });
    if (!r.ok) return null;
    return ((await r.json()) as { data: Guide }).data;
  } catch {
    return null;
  }
}
