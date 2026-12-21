// Client stubs of the former server actions: each calls the endpoint under
// src/api/actions/ that holds the action's body. saveChatModelAsCookie had no
// caller and is dropped: the model selector sets the cookie itself.
import type { VisibilityType } from "@/components/chat/visibility-selector";
import { callAction } from "@/lib/actions";

export async function deleteTrailingMessages({
  id,
}: {
  id: string;
}): Promise<void> {
  await callAction("delete-trailing-messages", { id });
}

export async function updateChatVisibility({
  chatId,
  visibility,
}: {
  chatId: string;
  visibility: VisibilityType;
}): Promise<void> {
  await callAction("update-chat-visibility", { chatId, visibility });
}
