// Formerly a "use server" module: the functions keep their names and
// signatures, and post their arguments to the endpoints under /api/actions.
import type { VisibilityType } from "@/components/chat/visibility-selector";

async function callAction<T>(path: string, args: unknown[]): Promise<T> {
  const response = await fetch(path, {
    body: JSON.stringify(args),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(body?.error ?? `Action failed: ${response.status}`);
  }
  return response.status === 204
    ? (undefined as T)
    : ((await response.json()) as T);
}

export async function saveChatModelAsCookie(model: string): Promise<void> {
  await callAction("/api/actions/save-chat-model-as-cookie", [model]);
}

export async function deleteTrailingMessages({
  id,
}: {
  id: string;
}): Promise<void> {
  await callAction("/api/actions/delete-trailing-messages", [{ id }]);
}

export async function updateChatVisibility({
  chatId,
  visibility,
}: {
  chatId: string;
  visibility: VisibilityType;
}): Promise<void> {
  await callAction("/api/actions/update-chat-visibility", [
    { chatId, visibility },
  ]);
}
