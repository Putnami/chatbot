import type { VisibilityType } from "@/components/chat/visibility-selector";

async function post(path: string, body: unknown) {
  const response = await fetch(path, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  if (!response.ok) {
    throw new Error((await response.json()).error ?? "Request failed");
  }
}

// Client calls that replace the server actions of app/(chat)/actions.ts.
export function deleteTrailingMessages({ id }: { id: string }) {
  return post("/api/chat/trailing-messages", { id });
}

export function updateChatVisibility({
  chatId,
  visibility,
}: {
  chatId: string;
  visibility: VisibilityType;
}) {
  return post("/api/chat/visibility", { chatId, visibility });
}
