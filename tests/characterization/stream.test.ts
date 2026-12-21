import { expect, test } from "@playwright/test";
import { guestClient, sendChat, streamText } from "./helpers";

test.describe("Chat stream protocol", () => {
  test("POST /api/chat answers a UI message stream over SSE", async () => {
    const client = await guestClient();
    const { response, events, done } = await sendChat(client, "Hello");

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/event-stream");
    expect(response.headers()["x-vercel-ai-ui-message-stream"]).toBe("v1");
    expect(done).toBe(true);

    const types = events
      .map((event) => event.type)
      .filter((type) => !type.startsWith("data-"));
    expect(types[0]).toBe("start");
    expect(types).toContain("start-step");
    expect(types).toContain("text-start");
    expect(types).toContain("text-end");
    expect(types).toContain("finish-step");
    expect(types.at(-1)).toBe("finish");

    expect(streamText(events).trim()).toBe("Hello! How can I help you today?");

    const waiting = events.find(
      (event) => event.type === "data-waiting-status"
    );
    expect(waiting).toMatchObject({ data: { phase: "waiting" } });

    const title = events.find((event) => event.type === "data-chat-title");
    expect(title).toMatchObject({ data: "Test Conversation" });

    const start = events.find((event) => event.type === "start") ?? {};
    expect(typeof start.messageId).toBe("string");
  });

  test("the stream arrives in several chunks, not all at once", async ({
    page,
  }) => {
    await page.goto("/");
    const reads = await page.evaluate(async () => {
      const response = await fetch("/api/chat", {
        body: JSON.stringify({
          id: crypto.randomUUID(),
          message: {
            id: crypto.randomUUID(),
            parts: [{ text: "Hello", type: "text" }],
            role: "user",
          },
          selectedChatModel: "moonshotai/kimi-k2.5",
          selectedVisibilityType: "private",
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const reader = response.body?.getReader();
      if (!reader) {
        return 0;
      }
      let count = 0;
      for (;;) {
        // biome-ignore lint/performance/noAwaitInLoops: reads a stream in order
        const { done } = await reader.read();
        if (done) {
          break;
        }
        count += 1;
      }
      return count;
    });
    expect(reads).toBeGreaterThan(2);
  });

  test("the title of a new chat is saved", async () => {
    const client = await guestClient();
    const { body } = await sendChat(client, "Hello");
    await expect
      .poll(async () => {
        const history = await (await client.get("/api/history")).json();
        return history.chats.find((c: { id: string }) => c.id === body.id)
          ?.title;
      })
      .toBe("Test Conversation");
  });

  test("the weather prompt gets the weather answer", async () => {
    const client = await guestClient();
    const { events } = await sendChat(client, "What is the weather?");
    expect(streamText(events)).toContain("sunny");
  });
});
