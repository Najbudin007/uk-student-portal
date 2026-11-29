"use client";
import { usePathname } from "next/navigation";
import { FlagGate } from "./domain";
import { useStore } from "@/lib/store";

/** Routes of the university & course finder, which moves to Phase 2. Kept behind a flag so it can be switched back on. */
const PHASE2_ROUTES = /^\/(courses|universities|compare|shortlist|saved-searches)(\/|$)/;

/**
 * Path-based gate in the root layout. Flags live on the client, so before hydration the page is still rendered (hidden):
 * that keeps server behaviour intact — notFound() still returns HTTP 404 and metadata still resolves.
 */
export function PhaseRouteGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { hydrated, flags } = useStore();
  if (!PHASE2_ROUTES.test(pathname)) return <>{children}</>;
  if (!hydrated) return <div hidden>{children}</div>;
  if (flags["phase2.directory"]) return <>{children}</>;
  return <FlagGate flag="phase2.directory" title="University and course comparison">{null}</FlagGate>;
}
