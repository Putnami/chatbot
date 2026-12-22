import { endpoint } from "@putnami/application";
import { auth } from "@/lib/auth";
import { deleteMessagesByChatIdAfterTimestamp, getChatById, getMessageById } from "@/lib/db/queries";

// The deleteTrailingMessages server action of app/(chat)/actions.ts.
export const POST = endpoint().handle(async (ctx) => {
  const [{ id }] = (await ctx.req.json()) as [{ id: string }];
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
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await deleteMessagesByChatIdAfterTimestamp({
    chatId: message.chatId,
    timestamp: message.createdAt,
  });
  return Response.json(null);
});
