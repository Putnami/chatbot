import {
  type APIRequestContext,
  type APIResponse,
  expect,
  request,
} from "@playwright/test";
import postgres from "postgres";

export const BASE_URL = `http://localhost:${process.env.PORT || 3000}`;

export const CHAT_MODEL = "moonshotai/kimi-k2.5";

/** A request context with no session, which does not follow redirects. */
export function anonymousContext() {
  return request.newContext({ baseURL: BASE_URL, maxRedirects: 0 });
}

/** A new guest: a request context that went through the guest sign-in. */
export async function guestContext(): Promise<APIRequestContext> {
  const ctx = await anonymousContext();
  const res = await ctx.get("/api/auth/guest?redirectUrl=%2F");
  expectRedirect(res, "/");
  return ctx;
}

export function isRedirect(res: APIResponse) {
  return res.status() >= 300 && res.status() < 400;
}

/** Asserts a redirect, and returns the path and query of its target. */
export function expectRedirect(res: APIResponse, expected?: string) {
  expect(isRedirect(res), `status ${res.status()} is a redirect`).toBe(true);
  const { location } = res.headers();
  expect(location).toBeTruthy();
  const target = new URL(location, BASE_URL);
  const pathAndQuery = `${target.pathname}${target.search}`;
  if (expected !== undefined) {
    expect(pathAndQuery).toBe(expected);
  }
  return pathAndQuery;
}

export type StreamChunk = { type: string; [key: string]: unknown };

/** Parses a UI message stream (server-sent events) into its chunks. */
export function parseUIMessageStream(body: string) {
  const frames = body
    .split("\n\n")
    .map((frame) => frame.trim())
    .filter(Boolean);
  const done = frames.at(-1) === "data: [DONE]";
  const chunks = frames
    .filter((frame) => frame !== "data: [DONE]")
    .map((frame) => {
      expect(frame.startsWith("data: ")).toBe(true);
      return JSON.parse(frame.slice("data: ".length)) as StreamChunk;
    });
  return { chunks, done };
}

export function textOf(chunks: StreamChunk[]) {
  return chunks
    .filter((chunk) => chunk.type === "text-delta")
    .map((chunk) => chunk.delta)
    .join("");
}

export function chatBody({
  chatId = crypto.randomUUID(),
  messageId = crypto.randomUUID(),
  text = "Hello",
  visibility = "private",
}: {
  chatId?: string;
  messageId?: string;
  text?: string;
  visibility?: "private" | "public";
} = {}) {
  return {
    id: chatId,
    message: {
      id: messageId,
      parts: [{ text, type: "text" }],
      role: "user",
    },
    selectedChatModel: CHAT_MODEL,
    selectedVisibilityType: visibility,
  };
}

/** Posts a first message to a new chat and reads the whole stream. */
export async function createChat(
  ctx: APIRequestContext,
  options: Parameters<typeof chatBody>[0] = {}
) {
  const body = chatBody(options);
  const res = await ctx.post("/api/chat", { data: body });
  expect(res.status()).toBe(200);
  const stream = parseUIMessageStream(await res.text());
  return { chatId: body.id, messageId: body.message.id, res, stream };
}

let sql: postgres.Sql | undefined;

/** The app's database, for the fixtures the HTTP API cannot create. */
export function db() {
  if (!sql) {
    const url = process.env.POSTGRES_URL;
    if (!url) {
      throw new Error("POSTGRES_URL is required by the characterization tests");
    }
    sql = postgres(url, { max: 2 });
  }
  return sql;
}

export async function userIdOfChat(chatId: string) {
  const [row] = await db()`select "userId" from "Chat" where id = ${chatId}`;
  return row?.userId as string;
}

/** A 1x1 PNG. */
export const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
