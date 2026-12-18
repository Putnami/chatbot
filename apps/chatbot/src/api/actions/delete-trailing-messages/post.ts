import { auth } from "@/lib/auth/server";
import {
  deleteMessagesByChatIdAfterTimestamp,
  getChatById,
  getMessageById,
} from "@/lib/db/queries";
import { route } from "@/lib/next-compat/route";

// Was the `deleteTrailingMessages` server action of app/(chat)/actions.ts.
export default route(async (request) => {
  const { id } = (await request.json()) as { id: string };
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const [message] = await getMessageById({ id });
  if (!message) {
    return Response.json({ error: "Message not found" }, { status: 404 });
  }
  const chat = await getChatById({ id: message.chatId });
  if (!chat || chat.userId !== session.user.id) {
    return Response.json({ error: "Unauthorized" }, { status: 403 });
  }
  await deleteMessagesByChatIdAfterTimestamp({
    chatId: message.chatId,
    timestamp: message.createdAt,
  });
  return Response.json({ ok: true });
});
