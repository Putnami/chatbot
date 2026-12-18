import { endpoint } from "@putnami/application";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  deleteMessagesByChatIdAfterTimestamp,
  getChatById,
  getMessageById,
} from "@/lib/db/queries";

const bodySchema = z.object({ id: z.string() });

// The former `deleteTrailingMessages` server action of app/(chat)/actions.ts.
export const POST = endpoint().handle(async (ctx) => {
  const { id } = bodySchema.parse(await ctx.req.json());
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
