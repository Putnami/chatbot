// The server actions became endpoints under src/api/actions/: these keep
// their names and signatures for the components that call them.
import type { VisibilityType } from "@/components/chat/visibility-selector";
import { callAction } from "@/lib/call-action";

export async function deleteTrailingMessages({ id }: { id: string }) {
  await callAction<null>("delete-trailing-messages", { id });
}

export async function updateChatVisibility({ chatId, visibility }: { chatId: string; visibility: VisibilityType }) {
  await callAction<null>("update-chat-visibility", { chatId, visibility });
}
