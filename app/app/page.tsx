import { Chat } from "@/components/Chat";
import { requirePlanUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { translator } from "@/lib/i18n";
import { telegramConnected } from "@/lib/telegram";

export default async function NewChatPage() {
  const user = await requirePlanUser();
  const [google, form, tg, t] = await Promise.all([
    db().getConnection(user.id, "google"),
    db().getChannelToken(user.id, "form"),
    telegramConnected(user.id),
    translator(),
  ]);
  return (
    <Chat
      key="new"
      ui={t.lang}
      conversationId={null}
      initial={[]}
      firstName={user.name.split(" ")[0]}
      timezone={user.timezone}
      connected={Boolean(google || form || tg)}
    />
  );
}
