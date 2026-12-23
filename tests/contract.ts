import { type APIRequestContext, request } from "@playwright/test";

export const PORT = process.env.PORT || 3000;
export const BASE_URL = `http://localhost:${PORT}`;

/** A request context that holds the session of a fresh guest user. */
export async function newGuest(): Promise<APIRequestContext> {
  const context = await request.newContext({ baseURL: BASE_URL });
  const response = await context.get("/");
  if (!response.ok()) {
    throw new Error(`guest sign-in failed: ${response.status()}`);
  }
  return context;
}

/** A request context with no session at all, that does not follow redirects. */
export function anonymous(): Promise<APIRequestContext> {
  return request.newContext({ baseURL: BASE_URL });
}

export function uuid(): string {
  return crypto.randomUUID();
}

export type StreamEvent = { type: string; [key: string]: unknown };

/** Parses the body of an AI SDK UI message stream (server-sent events). */
export function parseUIMessageStream(body: string): {
  events: StreamEvent[];
  done: boolean;
} {
  const events: StreamEvent[] = [];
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
    events.push(JSON.parse(data));
  }
  return { done, events };
}

export function userMessage(text: string) {
  return {
    id: uuid(),
    parts: [{ text, type: "text" }],
    role: "user",
  };
}

/** Sends one user message to /api/chat and returns the parsed stream. */
export async function sendChatMessage(
  context: APIRequestContext,
  chatId: string,
  text: string
) {
  const message = userMessage(text);
  const response = await context.post("/api/chat", {
    data: {
      id: chatId,
      message,
      selectedChatModel: "moonshotai/kimi-k2.5",
      selectedVisibilityType: "private",
    },
  });
  const body = await response.text();
  return { body, message, response };
}

/** A 1x1 transparent PNG. */
export const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
);
