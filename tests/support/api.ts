import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  type APIRequestContext,
  type APIResponse,
  expect,
  request,
} from "@playwright/test";

export const baseURL = `http://localhost:${process.env.PORT || 3000}`;

/** A fresh HTTP client with no cookies: an anonymous visitor. */
export function anonymousClient(): Promise<APIRequestContext> {
  return request.newContext({ baseURL });
}

/** A fresh HTTP client that went through the guest sign-in, as a first visit does. */
export async function guestClient(): Promise<APIRequestContext> {
  const client = await anonymousClient();
  const response = await client.get("/");
  expect(response.status()).toBe(200);
  return client;
}

/** The path and query of a redirect's Location, whatever its host. */
export function locationOf(response: APIResponse): string {
  const { location } = response.headers();
  expect(location, "redirect has a Location").toBeTruthy();
  const url = new URL(location, baseURL);
  return url.pathname + url.search;
}

export function expectRedirect(response: APIResponse) {
  expect(response.status()).toBeGreaterThanOrEqual(300);
  expect(response.status()).toBeLessThan(400);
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

export function textOf(events: StreamEvent[]): string {
  return events
    .filter((e) => e.type === "text-delta")
    .map((e) => String(e.delta))
    .join("");
}

export function chatBody(
  text: string,
  options: { chatId?: string; visibility?: "public" | "private" } = {}
) {
  return {
    id: options.chatId ?? randomUUID(),
    message: {
      id: randomUUID(),
      parts: [{ text, type: "text" }],
      role: "user",
    },
    selectedChatModel: "moonshotai/kimi-k2.5",
    selectedVisibilityType: options.visibility ?? "private",
  };
}

/** Starts a chat through the API and reads its whole stream. */
export async function createChat(
  client: APIRequestContext,
  text = "Hello",
  visibility: "public" | "private" = "private"
) {
  const body = chatBody(text, { visibility });
  const response = await client.post("/api/chat", { data: body });
  expect(response.status()).toBe(200);
  const stream = parseUIMessageStream(await response.text());
  return { chatId: body.id, messageId: body.message.id, response, stream };
}

/** Runs SQL against the app's database, only to set up what no route can create. */
export function sql(statement: string): string {
  const url =
    process.env.POSTGRES_URL ?? "postgres://postgres@localhost:5432/chatbot";
  return execFileSync("psql", [url, "-At", "-c", statement], {
    encoding: "utf8",
  }).trim();
}

/** A user's id, read from the database by the chats they own. */
export function ownerOfChat(chatId: string): string {
  return sql(`select "userId" from "Chat" where id = '${chatId}'`);
}

export const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
