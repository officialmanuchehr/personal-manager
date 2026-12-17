import { NextResponse } from "next/server";
import { respond } from "@/lib/agent";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPlan } from "@/lib/plans";

export const maxDuration = 60;

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const plan = getPlan(user.plan);
  if (!plan) return NextResponse.json({ error: "Choose a plan first." }, { status: 402 });

  const body = (await req.json().catch(() => ({}))) as { message?: string; conversationId?: string };
  const text = (body.message ?? "").trim().slice(0, 4000);
  if (!text) return NextResponse.json({ error: "Empty message." }, { status: 400 });

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const used = await db().countUserMessagesSince(user.id, monthStart);
  if (used >= plan.monthlyMessages) {
    return NextResponse.json(
      { error: `You've used all ${plan.monthlyMessages} messages in the ${plan.name} plan this month. Upgrade on the Plan page.` },
      { status: 429 },
    );
  }

  let conversation = body.conversationId ? await db().getConversation(user.id, body.conversationId) : null;
  if (!conversation) {
    conversation = await db().createConversation(user.id, text.length > 48 ? text.slice(0, 45) + "..." : text);
  }

  await db().addMessage({ conversation_id: conversation.id, user_id: user.id, role: "user", content: text });
  const history = await db().listMessages(conversation.id, 30);

  let reply: string;
  try {
    reply = await respond(user, history);
  } catch (e) {
    console.error("chat error", e);
    reply = "Sorry, something went wrong on my side. Please try again in a moment.";
  }
  const saved = await db().addMessage({ conversation_id: conversation.id, user_id: user.id, role: "assistant", content: reply });
  await db().touchConversation(conversation.id);

  return NextResponse.json({ conversationId: conversation.id, reply: saved.content, usedThisMonth: used + 1 });
}
