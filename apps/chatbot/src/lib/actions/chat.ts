import type { VisibilityType } from "@/components/chat/visibility-selector";

// Client calls that replace the server actions of app/(chat)/actions.ts.
// `saveChatModelAsCookie` had no caller and is dropped (the model selector
// writes the `chat-model` cookie in the browser).

async function post(path: string, body: unknown) {
  const response = await fetch(path, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  if (!response.ok) {
    throw new Error((await response.json()).error ?? "Request failed");
  }
}

export function deleteTrailingMessages({ id }: { id: string }) {
  return post("/api/actions/delete-trailing-messages", { id });
}

export function updateChatVisibility({
  chatId,
  visibility,
}: {
  chatId: string;
  visibility: VisibilityType;
}) {
  return post("/api/actions/update-chat-visibility", { chatId, visibility });
}
