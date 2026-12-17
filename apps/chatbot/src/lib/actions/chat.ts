// Client stubs of the chat server actions (src/server/chat-actions.ts).
import type { VisibilityType } from "@/components/chat/visibility-selector";
import { callServerAction } from "./call";

export function deleteTrailingMessages(args: { id: string }) {
  return callServerAction<void>("delete-trailing-messages", args);
}

export function updateChatVisibility(args: {
  chatId: string;
  visibility: VisibilityType;
}) {
  return callServerAction<void>("update-chat-visibility", args);
}
