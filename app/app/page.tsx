import { Chat } from "@/components/Chat";
import { requirePlanUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function NewChatPage() {
  const user = await requirePlanUser();
  const google = await db().getConnection(user.id, "google");
  return <Chat key="new" conversationId={null} initial={[]} firstName={user.name.split(" ")[0]} timezone={user.timezone} connected={Boolean(google)} />;
}
