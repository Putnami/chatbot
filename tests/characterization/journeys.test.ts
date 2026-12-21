import { expect, test } from "@playwright/test";
import { BASE_URL } from "./helpers";

const CHAT_URL_REGEX = /\/chat\/([\w-]+)$/;

async function sendFromHome(
  page: import("@playwright/test").Page,
  text: string
): Promise<string> {
  await page.goto("/");
  await page.getByTestId("multimodal-input").fill(text);
  await page.getByTestId("send-button").click();
  await expect(page).toHaveURL(CHAT_URL_REGEX);
  await expect(page.getByTestId("message-assistant").last()).toContainText(
    "Hello! How can I help you today?"
  );
  const match = page.url().match(CHAT_URL_REGEX);
  return match?.[1] ?? "";
}

test.describe("Chat journeys", () => {
  test("a sent message streams its full answer and survives a reload", async ({
    page,
  }) => {
    await sendFromHome(page, "Hello");
    await page.reload();
    await expect(page.getByTestId("message-user").first()).toContainText(
      "Hello"
    );
    await expect(page.getByTestId("message-assistant").first()).toContainText(
      "Hello! How can I help you today?"
    );
  });

  test("the chat appears in the sidebar history", async ({ page, context }) => {
    await context.addCookies([
      { name: "sidebar_state", url: BASE_URL, value: "true" },
    ]);
    await sendFromHome(page, "Hello");
    await page.goto("/");
    await expect(page.getByText("Test Conversation").first()).toBeVisible();
  });

  test("an upvote is saved", async ({ page }) => {
    const chatId = await sendFromHome(page, "Hello");
    const assistant = page.getByTestId("message-assistant").last();
    await assistant.hover();
    await page.getByTestId("message-upvote").click();
    await expect(page.getByText("Upvoted Response!")).toBeVisible();
    const votes = await (
      await page.request.get(`/api/vote?chatId=${chatId}`)
    ).json();
    expect(votes).toHaveLength(1);
    expect(votes[0].isUpvoted).toBe(true);
  });

  test("changing the visibility is saved", async ({ page, context }) => {
    await context.addCookies([
      { name: "sidebar_state", url: BASE_URL, value: "true" },
    ]);
    const chatId = await sendFromHome(page, "Hello");
    await page.getByTestId("visibility-selector").click();
    await page.getByTestId("visibility-selector-item-public").click();
    await expect
      .poll(async () => {
        const json = await (
          await page.request.get(`/api/messages?chatId=${chatId}`)
        ).json();
        return json.visibility;
      })
      .toBe("public");
  });

  test("editing a message replaces it and its answer", async ({ page }) => {
    const chatId = await sendFromHome(page, "Hello");
    const userMessage = page.getByTestId("message-user").first();
    await userMessage.hover();
    await page.getByTestId("message-edit-button").click();
    const input = page.getByTestId("multimodal-input");
    await expect(input).toHaveAttribute("placeholder", "Edit your message...");
    await input.fill("What is the weather?");
    await page.getByTestId("send-button").click();
    await expect(page.getByTestId("message-assistant").last()).toContainText(
      "sunny"
    );
    await expect
      .poll(async () => {
        const json = await (
          await page.request.get(`/api/messages?chatId=${chatId}`)
        ).json();
        return json.messages.map(
          (m: { role: string; parts: { text?: string }[] }) =>
            `${m.role}:${m.parts.map((p) => p.text ?? "").join("")}`
        );
      })
      .toEqual([
        "user:What is the weather?",
        "assistant:The weather in San Francisco is sunny and 72°F. ",
      ]);
  });

  test("selecting a model is remembered across reloads", async ({ page }) => {
    await sendFromHome(page, "Hello");
    const modelButton = page.getByTestId("model-selector");
    await modelButton.click();
    await page.getByRole("option", { name: /DeepSeek V3\.2/ }).click();
    await expect(modelButton).toContainText("DeepSeek V3.2");
    await page.reload();
    await expect(page.getByTestId("model-selector")).toContainText(
      "DeepSeek V3.2"
    );
  });

  test("the page has the app title", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Next.js Chatbot Template");
  });
});
