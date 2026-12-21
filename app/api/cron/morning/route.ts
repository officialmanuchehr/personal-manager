import { sendMorningSummaries } from "@/lib/alerts";

export const maxDuration = 60;

/** Vercel Cron (vercel.json): sends each owner their morning summary in Telegram. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Forbidden", { status: 403 });
  }
  const result = await sendMorningSummaries();
  console.log("morning summaries", result);
  return Response.json(result);
}
