import type { VisibilityType } from "@/components/chat/visibility-selector";
import { auth } from "@/lib/auth/server";
import { getChatById, updateChatVisibilityById } from "@/lib/db/queries";
import { route } from "@/lib/next-compat/route";

// Was the `updateChatVisibility` server action of app/(chat)/actions.ts.
export default route(async (request) => {
  const { chatId, visibility } = (await request.json()) as {
    chatId: string;
    visibility: VisibilityType;
  };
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
