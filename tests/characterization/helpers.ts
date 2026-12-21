import { randomUUID } from "node:crypto";
import {
  type APIRequestContext,
  type APIResponse,
  request as playwrightRequest,
} from "@playwright/test";

export const BASE_URL = `http://localhost:${process.env.PORT || 3000}`;

export const REDIRECT_STATUSES = [301, 302, 303, 307, 308];

/** A fresh HTTP client with its own cookie jar. */
export async function newClient(): Promise<APIRequestContext> {
  return await playwrightRequest.newContext({ baseURL: BASE_URL });
}

/** A client holding a guest session, obtained the way a browser gets one. */
export async function guestClient(): Promise<APIRequestContext> {
  const client = await newClient();
  const response = await client.get("/");
  if (response.status() !== 200) {
    throw new Error(`guest session failed: ${response.status()}`);
  }
  return client;
}

export function chatBody(
  text: string,
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    id: randomUUID(),
    message: {
      id: randomUUID(),
      parts: [{ text, type: "text" }],
      role: "user",
    },
    selectedChatModel: "moonshotai/kimi-k2.5",
    selectedVisibilityType: "private",
    ...overrides,
  };
}

export type StreamEvent = { type: string; [key: string]: unknown };

/** Parses a UI message stream (server-sent events) into its events. */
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
    events.push(JSON.parse(data) as StreamEvent);
  }
  return { done, events };
}

export function streamText(events: StreamEvent[]): string {
  return events
    .filter((event) => event.type === "text-delta")
    .map((event) => String(event.delta))
    .join("");
}

/** Sends one chat message and waits for the whole stream. */
export async function sendChat(
  client: APIRequestContext,
  text: string,
  overrides: Record<string, unknown> = {}
): Promise<{
  body: Record<string, unknown>;
  response: APIResponse;
  events: StreamEvent[];
  done: boolean;
}> {
  const body = chatBody(text, overrides);
  const response = await client.post("/api/chat", { data: body });
  const parsed = parseUIMessageStream(await response.text());
  return { body, response, ...parsed };
}

export async function expectJsonError(
  response: APIResponse,
  status: number,
  code: string
): Promise<Record<string, unknown>> {
  if (response.status() !== status) {
    throw new Error(
      `expected ${status}, got ${response.status()}: ${await response.text()}`
    );
  }
  const json = (await response.json()) as Record<string, unknown>;
  if (json.code !== code) {
    throw new Error(`expected code ${code}, got ${JSON.stringify(json)}`);
  }
  if (typeof json.message !== "string" || json.message.length === 0) {
    throw new Error(`expected a message, got ${JSON.stringify(json)}`);
  }
  return json;
}

export function uniqueEmail(): string {
  return `user-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}
