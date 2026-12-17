import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { appUrl, googleAuthUrl, googleConfigured } from "@/lib/google";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${appUrl()}/login`);
  if (!googleConfigured()) return NextResponse.redirect(`${appUrl()}/app/connections?error=google_not_configured`);
  const state = randomBytes(24).toString("base64url");
  (await cookies()).set("g_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/connect/google",
    maxAge: 600,
  });
  return NextResponse.redirect(googleAuthUrl(state));
}
