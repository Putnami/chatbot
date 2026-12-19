import { endpoint, forbidden } from "@putnami/application";
import { auth } from "@/lib/auth";
import {
  deleteMessagesByChatIdAfterTimestamp,
  getChatById,
  getMessageById,
} from "@/lib/db/queries";

export const POST = endpoint().handle(async (ctx) => {
  const [{ id }] = (await ctx.req.json()) as [{ id: string }];
  const session = await auth();
  if (!session?.user?.id) {
    return forbidden({ error: "Unauthorized" });
  }

  const [message] = await getMessageById({ id });
  if (!message) {
    return forbidden({ error: "Message not found" });
  }

  const chat = await getChatById({ id: message.chatId });
  if (!chat || chat.userId !== session.user.id) {
    return forbidden({ error: "Unauthorized" });
  }

  await deleteMessagesByChatIdAfterTimestamp({
    chatId: message.chatId,
    timestamp: message.createdAt,
  });
  return null;
});
