import type { VisibilityType } from "@/components/chat/visibility-selector";
import { callAction } from "@/lib/actions/call";

export function deleteTrailingMessages({ id }: { id: string }) {
  return callAction<null>("delete-trailing-messages", [{ id }]);
}

export function updateChatVisibility({
  chatId,
  visibility,
}: {
  chatId: string;
  visibility: VisibilityType;
}) {
  return callAction<null>("update-chat-visibility", [{ chatId, visibility }]);
}
