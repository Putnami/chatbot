import type {
  APIRequestContext,
  APIResponse,
  Browser,
  BrowserContext,
  Page,
} from "@playwright/test";
import { generateId } from "ai";
import postgres from "postgres";

/**
 * Helpers of the characterization oracle. They speak HTTP to the app only
 * through public URLs, so the same tests run against any server that serves
 * the app at the Playwright base URL.
 */

export const BASE_URL = `http://localhost:${process.env.PORT || 3000}`;

export function uuid() {
  return crypto.randomUUID();
}

/** A browser context that holds a guest session, created the way a visitor gets one. */
export async function guestContext(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext({ baseURL: BASE_URL });
  const response = await context.request.get("/");
  if (response.status() !== 200) {
    throw new Error(`guest session: GET / answered ${response.status()}`);
  }
  return context;
}

/** A browser context with a registered (regular) user, signed in through the UI. */
export async function registeredContext(browser: Browser) {
  const context = await guestContext(browser);
  const page = await context.newPage();
  const email = `oracle-${Date.now()}-${generateId().slice(0, 6)}@playwright.com`;
  const password = `pw-${generateId()}`;
  await page.goto("/register");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await page
    .getByTestId("user-email")
    .filter({ hasText: email })
    .waitFor({ state: "attached" });
  return { context, email, page, password };
}

/** Opens the sidebar when it is collapsed (its default state, icons only). */
export async function openSidebar(page: Page) {
  const sidebar = page.locator('[data-slot="sidebar"][data-state]').first();
  await sidebar.waitFor({ state: "attached" });
  if ((await sidebar.getAttribute("data-state")) !== "expanded") {
    await page.getByRole("button", { name: "Toggle Sidebar" }).first().click();
    await page
      .locator('[data-slot="sidebar"][data-state="expanded"]')
      .first()
      .waitFor({ state: "attached" });
  }
}

export function locationPath(response: APIResponse) {
  const { location } = response.headers();
  if (!location) {
    return null;
  }
  const url = new URL(location, BASE_URL);
  return `${url.pathname}${url.search}`;
}

export function isRedirect(response: APIResponse) {
  return response.status() >= 300 && response.status() < 400;
}

export function chatBody({
  chatId,
  text = "Hello there",
  messageId = uuid(),
  visibility = "private",
}: {
  chatId: string;
  text?: string;
  messageId?: string;
  visibility?: "private" | "public";
}) {
  return {
    id: chatId,
    message: {
      id: messageId,
      parts: [{ text, type: "text" }],
      role: "user",
    },
    selectedChatModel: "moonshotai/kimi-k2.5",
    selectedVisibilityType: visibility,
  };
}

export type StreamEvent = { type: string; [key: string]: unknown };

/** Parses an AI SDK UI message stream (server-sent events) into its events. */
export function parseUiStream(body: string) {
  const events: StreamEvent[] = [];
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

/** Posts one user message to /api/chat and reads the whole stream. */
export async function sendChat(
  request: APIRequestContext,
  options: Parameters<typeof chatBody>[0]
) {
  const response = await request.post("/api/chat", {
    data: chatBody(options),
  });
  const body = await response.text();
  return { body, response };
}

/** Waits until the chat's assistant message is stored (the stream's onEnd runs after the body ends). */
export async function waitForMessages(
  request: APIRequestContext,
  chatId: string,
  count: number,
  attempts = 50
): Promise<
  { messages: { id: string; role: string; parts: unknown[] }[] } & Record<
    string,
    unknown
  >
> {
  const response = await request.get(`/api/messages?chatId=${chatId}`);
  if (response.ok()) {
    const json = await response.json();
    if (json.messages.length >= count) {
      return json;
    }
  }
  if (attempts <= 1) {
    throw new Error(`chat ${chatId} never reached ${count} messages`);
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
  return waitForMessages(request, chatId, count, attempts - 1);
}

let sql: ReturnType<typeof postgres> | null = null;

/** Direct database access, used only to seed rows no route can create with the mock models. */
export function db() {
  if (!sql) {
    const url = process.env.POSTGRES_URL;
    if (!url) {
      throw new Error("POSTGRES_URL is required by the oracle");
    }
    sql = postgres(url, { max: 2 });
  }
  return sql;
}

/** A 1x1 PNG. */
export const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
