export type Readiness = "ready" | "borderline" | "not_ready";
export const READINESS: Record<Readiness, { label: string; tone: "verified" | "stale" | "disputed" }> = {
  ready: { label: "Interview-ready", tone: "verified" },
  borderline: { label: "Getting there", tone: "stale" },
  not_ready: { label: "Needs work", tone: "disputed" },
};
export const name = (p: { first_name: string; last_name: string }) => `${p.first_name} ${p.last_name}`.trim();
export const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
