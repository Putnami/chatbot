import { endpoint, HttpResponse } from "@putnami/application";
import type { VisibilityType } from "@/components/chat/visibility-selector";
import { auth } from "@/lib/auth";
import { getChatById, updateChatVisibilityById } from "@/lib/db/queries";

// The `updateChatVisibility` server action of app/(chat)/actions.ts.
export const POST = endpoint().handle(async (ctx) => {
  const [{ chatId, visibility }] = (await ctx.req.json()) as [
    { chatId: string; visibility: VisibilityType },
  ];
  const session = await auth();
  if (!session?.user?.id) {
    return new HttpResponse("Unauthorized", { status: 401 });
  }

  const chat = await getChatById({ id: chatId });
  if (!chat || chat.userId !== session.user.id) {
    return new HttpResponse("Unauthorized", { status: 401 });
  }

  await updateChatVisibilityById({ chatId, visibility });
  return { ok: true };
});
