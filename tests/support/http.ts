import {
  type APIRequestContext,
  type APIResponse,
  expect,
  request,
} from "@playwright/test";

export const BASE_URL = `http://localhost:${process.env.PORT || 3000}`;

/** A request context that holds a fresh guest session. */
export async function newGuest(): Promise<APIRequestContext> {
  const ctx = await request.newContext({ baseURL: BASE_URL });
  const res = await ctx.get("/api/auth/guest?redirectUrl=%2Fping");
  expect(res.status()).toBe(200);
  expect(await res.text()).toBe("pong");
  return ctx;
}

/** A request context with no cookie, that does not follow redirects. */
export function anonymous(): Promise<APIRequestContext> {
  return request.newContext({ baseURL: BASE_URL });
}

export function expectRedirect(res: APIResponse, location: RegExp | string) {
  expect(res.status()).toBeGreaterThanOrEqual(300);
  expect(res.status()).toBeLessThan(400);
  const header = res.headers().location ?? "";
  if (typeof location === "string") {
    expect(
      new URL(header, BASE_URL).pathname + new URL(header, BASE_URL).search
    ).toBe(location);
  } else {
    expect(header).toMatch(location);
  }
}

export async function expectChatbotError(
  res: APIResponse,
  status: number,
  code: string
) {
  expect(res.status()).toBe(status);
  const body = await res.json();
  expect(body.code).toBe(code);
  expect(typeof body.message).toBe("string");
  expect(body.message.length).toBeGreaterThan(0);
  return body;
}

export function chatRequestBody(
  id: string,
  text = "Hello there",
  messageId?: string
) {
  return {
    id,
    message: {
      id: messageId ?? crypto.randomUUID(),
      parts: [{ text, type: "text" }],
      role: "user",
    },
    selectedChatModel: "moonshotai/kimi-k2.5",
    selectedVisibilityType: "private",
  };
}

/** Parses an AI SDK UI message stream (SSE) into its JSON events. */
export function parseUiStream(body: string) {
  const events: Record<string, unknown>[] = [];
  let done = false;
  for (const line of body.split("\n")) {
    if (!line.startsWith("data: ")) {
      continue;
    }
    const data = line.slice("data: ".length);
    if (data === "[DONE]") {
      done = true;
      continue;
    }
    events.push(JSON.parse(data));
  }
  return { done, events };
}

/** Sends one user message to a new chat and waits for the whole stream. */
export async function createChat(ctx: APIRequestContext, text = "Hello there") {
  const id = crypto.randomUUID();
  const messageId = crypto.randomUUID();
  const res = await ctx.post("/api/chat", {
    data: chatRequestBody(id, text, messageId),
  });
  expect(res.status()).toBe(200);
  const stream = parseUiStream(await res.text());
  return { id, messageId, res, stream };
}
