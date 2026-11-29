import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { checkCsrf } from "@/lib/server/bff";

/** One-time nonce for Google sign-in: Google puts it in the ID token, core-api checks it (stops token replay). */
export async function POST(req: Request) {
  const bad = await checkCsrf(req);
  if (bad) return bad;
  const nonce = randomBytes(24).toString("base64url");
  (await cookies()).set("ir_gnonce", nonce, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth", maxAge: 600 });
  return NextResponse.json({ nonce });
}
