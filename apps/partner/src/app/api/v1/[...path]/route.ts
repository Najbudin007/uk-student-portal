import { NextResponse } from "next/server";
import { CORE_API_URL, errorResponse } from "@/lib/server/bff";

/**
 * GET-only relay for two core-api resources the browser loads directly:
 *  - signed recording playback (local storage only; the signature is the authorisation, valid ≤ 5 minutes);
 *  - a consultancy's public logo.
 */
const RECORDING = /^recordings\/[0-9A-HJKMNP-TV-Z]{26}$/;
const LOGO = /^consultancies\/[0-9A-HJKMNP-TV-Z]{26}\/logo$/;

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const path = (await ctx.params).path.join("/");
  if (!RECORDING.test(path) && !LOGO.test(path)) return errorResponse(404, "not_found", "Not found.");
  const range = req.headers.get("range");
  const res = await fetch(`${CORE_API_URL}/${path}${new URL(req.url).search}`, { headers: range ? { range } : {}, cache: "no-store" }).catch(() => null);
  if (!res) return errorResponse(503, "service_unavailable", "We can't reach the server right now.");
  const out = new Headers({ "X-Content-Type-Options": "nosniff", "Cache-Control": RECORDING.test(path) ? "private, no-store" : "public, max-age=3600" });
  for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) {
    const v = res.headers.get(h);
    if (v) out.set(h, v);
  }
  return new NextResponse(res.body, { status: res.status, headers: out });
}
