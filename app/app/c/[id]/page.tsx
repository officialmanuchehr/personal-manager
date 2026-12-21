import { notFound } from "next/navigation";
import { Chat } from "@/components/Chat";
import { requirePlanUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { translator } from "@/lib/i18n";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePlanUser();
  const conversation = await db().getConversation(user.id, id);
  if (!conversation) notFound();
  const [messages, t] = await Promise.all([db().listMessages(id, 200), translator()]);
  return (
    <Chat
      key={id}
      ui={t.lang}
      conversationId={id}
      initial={messages.map((m) => ({ id: m.id, role: m.role, content: m.content }))}
      firstName={user.name.split(" ")[0]}
      timezone={user.timezone}
      connected
    />
  );
}
