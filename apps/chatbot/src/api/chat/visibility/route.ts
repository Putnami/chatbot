import { endpoint } from "@putnami/application";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getChatById, updateChatVisibilityById } from "@/lib/db/queries";

const bodySchema = z.object({
  chatId: z.string(),
  visibility: z.enum(["public", "private"]),
});

// The former `updateChatVisibility` server action of app/(chat)/actions.ts.
export const POST = endpoint().handle(async (ctx) => {
  const { chatId, visibility } = bodySchema.parse(await ctx.req.json());
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const chat = await getChatById({ id: chatId });
  if (!chat || chat.userId !== session.user.id) {
    return Response.json({ error: "Unauthorized" }, { status: 403 });
  }

  await updateChatVisibilityById({ chatId, visibility });
  return Response.json({ ok: true });
});
