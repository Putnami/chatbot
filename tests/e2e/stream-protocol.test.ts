import { expect, test } from "@playwright/test";
import { guestContext, parseUiStream, sendChat, uuid } from "../oracle";

test.describe("Oracle: chat stream protocol", () => {
  test("POST /api/chat answers an AI SDK UI message stream", async ({
    browser,
  }) => {
    const context = await guestContext(browser);
    const chatId = uuid();
    const { body, response } = await sendChat(context.request, {
      chatId,
      text: "Hello stream",
    });

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/event-stream");
    expect(response.headers()["x-vercel-ai-ui-message-stream"]).toBe("v1");

    const { done, events } = parseUiStream(body);
    expect(done).toBe(true);
    const types = events.map((e) => e.type);
    expect(types).toContain("start");
    expect(types.indexOf("start")).toBeLessThan(types.indexOf("text-start"));
    expect(types).toContain("text-start");
    expect(types).toContain("text-end");
    expect(types.at(-1)).toBe("finish");

    const text = events
      .filter((e) => e.type === "text-delta")
      .map((e) => e.delta)
      .join("");
    expect(text.trim()).toBe("Hello! How can I help you today?");

    const waiting = events.find((e) => e.type === "data-waiting-status");
    expect(waiting).toBeTruthy();

    const title = events.find((e) => e.type === "data-chat-title");
    expect(title?.data).toBe("Test Conversation");
    await context.close();
  });

  test("the mock model answers by prompt", async ({ browser }) => {
    const context = await guestContext(browser);
    const { body } = await sendChat(context.request, {
      chatId: uuid(),
      text: "What is the weather?",
    });
    const text = parseUiStream(body)
      .events.filter((e) => e.type === "text-delta")
      .map((e) => e.delta)
      .join("");
    expect(text.trim()).toBe("The weather in San Francisco is sunny and 72°F.");
    await context.close();
  });
});
