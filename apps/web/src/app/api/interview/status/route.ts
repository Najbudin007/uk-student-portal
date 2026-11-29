import { NextResponse } from "next/server";
import { MODEL, aiConfigured } from "@/lib/interview/server/claude";

export const dynamic = "force-dynamic";

/** Tells the UI which engine will run, so it can label results honestly. */
export function GET() {
  const ai = aiConfigured();
  return NextResponse.json({ engine: ai ? "claude" : "local", model: ai ? MODEL : null });
}
