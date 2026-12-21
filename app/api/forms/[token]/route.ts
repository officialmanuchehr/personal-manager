import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readFormBody, summarizeForm } from "@/lib/forms";
import { alertNewItem } from "@/lib/alerts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

function sameHost(url: string | null, ref: string | null) {
  try {
    return Boolean(url && ref && new URL(url).host === new URL(ref).host);
  } catch {
    return false;
  }
}

const THANKS = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Thank you</title><body style="font-family:system-ui;display:grid;place-items:center;min-height:90vh;margin:0;background:#f3f2ee;color:#121212">
<div style="text-align:center"><h1 style="font-weight:500">Thank you!</h1><p>Your message was sent.</p>
<p><a href="javascript:history.back()" style="color:#121212">Go back</a></p></div></body>`;

/** Website form endpoint: each user gets a secret URL /api/forms/<token> to post their site's forms to. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (Number(req.headers.get("content-length") ?? 0) > 200_000) {
    return NextResponse.json({ ok: false, error: "Too large" }, { status: 413, headers: CORS });
  }
  const userId = /^[A-Za-z0-9_-]{16,80}$/.test(token) ? await db().findUserByChannelToken("form", token) : null;
  if (!userId) return NextResponse.json({ ok: false, error: "Unknown form endpoint" }, { status: 404, headers: CORS });

  const fields = await readFormBody(req);
  const referer = req.headers.get("referer");
  const wantsHtml = (req.headers.get("accept") ?? "").includes("text/html");

  // Honeypot: bots fill hidden fields. Pretend it worked and drop it.
  const spam = Boolean(fields._gotcha || fields._honeypot);
  const hasFields = Object.keys(fields).some((k) => !k.startsWith("_"));
  // One line per request (no personal data) so missing submissions can be traced in the logs.
  console.log(`form submission user=${userId.slice(0, 8)} fields=${Object.keys(fields).length} ${spam ? "spam-dropped" : hasFields ? "stored" : "empty-dropped"}`);
  if (!spam && Object.keys(fields).some((k) => !k.startsWith("_"))) {
    const s = summarizeForm(fields);
    let page: string | null = null;
    try {
      page = referer ? new URL(referer).pathname : null;
    } catch {}
    const item = {
      user_id: userId,
      channel: "form",
      external_id: null,
      sender_name: s.name,
      sender_contact: s.contact,
      subject: (fields._form || fields.form_name || page || "Website form").slice(0, 120),
      body: s.body,
      data: { fields: s.visible, email: s.email, phone: s.phone, page_url: referer, user_agent: req.headers.get("user-agent")?.slice(0, 200) ?? null },
    };
    if (await db().addInboxItem(item)) await alertNewItem(item);
  }

  if (wantsHtml) {
    const target = fields._redirect && sameHost(fields._redirect, referer) ? fields._redirect : null;
    if (target) return NextResponse.redirect(target, 303);
    return new Response(THANKS, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  return NextResponse.json({ ok: true }, { headers: CORS });
}
