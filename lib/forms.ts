import "server-only";

const MAX_FIELDS = 50;
const MAX_VALUE = 5000;

/** Read a form post in any common shape (JSON, urlencoded, multipart) into flat string fields. */
export async function readFormBody(req: Request): Promise<Record<string, string>> {
  const type = req.headers.get("content-type") ?? "";
  const out: Record<string, string> = {};
  const put = (k: string, v: unknown) => {
    if (Object.keys(out).length >= MAX_FIELDS) return;
    const key = String(k).slice(0, 100);
    const val = typeof v === "string" ? v : v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    out[key] = out[key] ? `${out[key]}, ${val}`.slice(0, MAX_VALUE) : val.slice(0, MAX_VALUE);
  };
  if (type.includes("application/json")) {
    const body = (await req.json().catch(() => null)) as unknown;
    if (body && typeof body === "object" && !Array.isArray(body)) {
      for (const [k, v] of Object.entries(body as Record<string, unknown>)) put(k, v);
    }
  } else if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
    const form = await req.formData().catch(() => null);
    form?.forEach((v, k) => {
      if (typeof v === "string") put(k, v);
      else put(k, `[file: ${v.name}]`);
    });
  } else {
    const text = await req.text().catch(() => "");
    if (text) put("message", text);
  }
  return out;
}

const pick = (f: Record<string, string>, re: RegExp) => {
  for (const [k, v] of Object.entries(f)) if (re.test(k) && v.trim()) return v.trim().slice(0, 200);
  return null;
};

/** Pull the usual contact fields out of whatever names the site used. */
export function summarizeForm(fields: Record<string, string>) {
  const visible = Object.fromEntries(Object.entries(fields).filter(([k]) => !k.startsWith("_")));
  const email = pick(visible, /e-?mail|почт/i);
  const phone = pick(visible, /phone|tel|mobile|whatsapp|телефон|номер/i);
  const first = pick(visible, /^(first[_ -]?name|fname|имя)$/i);
  const last = pick(visible, /^(last[_ -]?name|lname|фамилия)$/i);
  const name = pick(visible, /^(name|full[_ -]?name|your[_ -]?name|имя|фио)$/i) ?? ([first, last].filter(Boolean).join(" ") || null);
  const message = pick(visible, /message|comment|question|text|details|сообщ|коммент|вопрос/i);
  const body = Object.entries(visible)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n")
    .slice(0, 8000);
  return { name, contact: email ?? phone, email, phone, message, body, visible };
}
