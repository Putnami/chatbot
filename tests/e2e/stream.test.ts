import { expect, test } from "@playwright/test";
import { baseURL, createChat, guestClient, textOf } from "../support/api";

// The chat stream protocol: the AI SDK UI message stream that useChat reads.

test.describe("Chat stream", () => {
  test("POST /api/chat streams a UI message stream to its end", async () => {
    const client = await guestClient();
    const { response, stream } = await createChat(client, "Hello");
    expect(response.headers()["content-type"]).toContain("text/event-stream");
    expect(response.headers()["x-vercel-ai-ui-message-stream"]).toBe("v1");

    const types = stream.events.map((e) => e.type);
    expect(types.find((t) => !t.startsWith("data-"))).toBe("start");
    expect(types).toContain("text-start");
    expect(types).toContain("text-end");
    expect(types).toContain("finish");
    expect(types.filter((t) => t === "text-delta").length).toBeGreaterThan(1);
    expect(stream.done).toBe(true);
    expect(textOf(stream.events).trim()).toBe(
      "Hello! How can I help you today?"
    );
    expect(types).toContain("data-chat-title");
  });

  test("the mock answers by prompt", async () => {
    const client = await guestClient();
    const { stream } = await createChat(client, "What is the weather?");
    expect(textOf(stream.events).trim()).toBe(
      "The weather in San Francisco is sunny and 72°F."
    );
  });

  test("the browser renders the whole streamed answer", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("multimodal-input").fill("Hello");
    await page.getByTestId("send-button").click();
    const assistant = page.locator("[data-role='assistant']").first();
    await expect(assistant).toContainText("Hello! How can I help you today?");
    await expect(page).toHaveURL(new RegExp(`^${baseURL}/chat/[\\w-]+$`));
    await expect(page.getByTestId("send-button")).toBeVisible();
  });
});
