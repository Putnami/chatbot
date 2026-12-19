import type { APIRequestContext, APIResponse } from "@playwright/test";
import { expect } from "@playwright/test";

export const DEFAULT_MODEL = "moonshotai/kimi-k2.5";

// A 1x1 transparent PNG.
export const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
);

/** Visits the home page so the middleware creates a guest session. */
export async function startGuestSession(request: APIRequestContext) {
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  const state = await request.storageState();
  expect(state.cookies.length).toBeGreaterThan(0);
  return response;
}

export type StreamChunk = { type: string; [key: string]: unknown };

/** Parses an AI SDK UI message stream (server-sent events). */
export function parseUiMessageStream(body: string) {
  const chunks: StreamChunk[] = [];
  let done = false;
  for (const line of body.split("\n")) {
    if (!line.startsWith("data: ")) {
      continue;
    }
    const data = line.slice("data: ".length).trim();
    if (data === "[DONE]") {
      done = true;
      continue;
    }
    chunks.push(JSON.parse(data) as StreamChunk);
  }
  return { chunks, done };
}

export function chatRequestBody({
  chatId,
  messageId,
  text,
  visibility = "private",
  model = DEFAULT_MODEL,
}: {
  chatId: string;
  messageId: string;
  text: string;
  visibility?: "private" | "public";
  model?: string;
}) {
  return {
    id: chatId,
    message: {
      id: messageId,
      parts: [{ text, type: "text" }],
      role: "user",
    },
    selectedChatModel: model,
    selectedVisibilityType: visibility,
  };
}

/** Sends a chat message through the API and returns the parsed stream. */
export async function sendChatMessage(
  request: APIRequestContext,
  options: Parameters<typeof chatRequestBody>[0]
) {
  const response = await request.post("/api/chat", {
    data: chatRequestBody(options),
  });
  expect(response.status()).toBe(200);
  const body = await response.text();
  return { response, ...parseUiMessageStream(body) };
}

export async function expectChatbotError(
  response: APIResponse,
  status: number,
  code: string
) {
  expect(response.status()).toBe(status);
  const body = await response.json();
  expect(body.code).toBe(code);
  expect(typeof body.message).toBe("string");
  return body;
}

export function isRedirect(status: number) {
  return status >= 300 && status < 400;
}
