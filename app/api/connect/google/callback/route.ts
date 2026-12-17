import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { appUrl, exchangeCode } from "@/lib/google";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (q: string) => NextResponse.redirect(`${appUrl()}/app/connections?${q}`);
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${appUrl()}/login`);

  const jar = await cookies();
  const expected = jar.get("g_oauth_state")?.value;
  jar.delete({ name: "g_oauth_state", path: "/api/connect/google" });
  if (url.searchParams.get("error")) return back("error=google_denied");
  const code = url.searchParams.get("code");
  if (!code || !expected || url.searchParams.get("state") !== expected) return back("error=google_state");

  try {
    const t = await exchangeCode(code);
    await db().upsertConnection({
      user_id: user.id,
      provider: "google",
      account_email: t.email,
      access_token_enc: encrypt(t.access_token),
      refresh_token_enc: t.refresh_token ? encrypt(t.refresh_token) : null,
      expires_at: Date.now() + t.expires_in * 1000,
      scopes: t.scope ?? null,
      demo: false,
    });
  } catch (e) {
    console.error("google oauth", e);
    return back("error=google_failed");
  }
  return back("connected=google");
}
