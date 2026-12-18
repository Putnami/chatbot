import { expect, test } from "@playwright/test";
import {
  guestContext,
  openSidebar,
  PNG_BYTES,
  sendChat,
  uuid,
  waitForMessages,
} from "../oracle";

const CHAT_URL = /\/chat\/([\w-]+)$/;

async function startChat(page: import("@playwright/test").Page, text: string) {
  await page.goto("/");
  await page.getByTestId("multimodal-input").fill(text);
  await page.getByTestId("send-button").click();
  await expect(page).toHaveURL(CHAT_URL);
  await expect(page.getByTestId("message-assistant").first()).toContainText(
    "How can I help you today?"
  );
  const chatId = CHAT_URL.exec(page.url())?.[1] as string;
  return chatId;
}

test.describe("Oracle: chat UI flows", () => {
  test("a chat reloads with its messages and appears in the sidebar", async ({
    page,
  }) => {
    const chatId = await startChat(page, "Hello from the UI");
    await waitForMessages(page.request, chatId, 2);
    await page.reload();
    await expect(page.getByTestId("message-user")).toContainText(
      "Hello from the UI"
    );
    await expect(page.getByTestId("message-assistant")).toContainText(
      "Hello! How can I help you today?"
    );
    await expect(
      page.locator(`a[href$="/chat/${chatId}"]`).first()
    ).toContainText("Test Conversation");
  });

  test("navigating to another chat from the sidebar shows it", async ({
    page,
  }) => {
    const first = await startChat(page, "Hello first");
    await waitForMessages(page.request, first, 2);
    const second = await startChat(page, "Hello second");
    await waitForMessages(page.request, second, 2);
    await openSidebar(page);
    await page.locator(`a[href$="/chat/${first}"]:visible`).first().click();
    await expect(page).toHaveURL(new RegExp(`/chat/${first}$`));
    await expect(page.getByTestId("message-user")).toContainText("Hello first");
  });

  test("upvoting a response records the vote", async ({ page }) => {
    const chatId = await startChat(page, "Hello vote");
    await waitForMessages(page.request, chatId, 2);
    await page.getByTestId("message-assistant").first().hover();
    await page.getByTestId("message-upvote").first().click();
    await expect(page.getByText("Upvoted Response!")).toBeVisible();
    const votes = await (
      await page.request.get(`/api/vote?chatId=${chatId}`)
    ).json();
    expect(votes).toHaveLength(1);
    expect(votes[0].isUpvoted).toBe(true);
  });

  test("making a chat public lets another user read it", async ({
    browser,
    page,
  }) => {
    const chatId = await startChat(page, "Hello public");
    await waitForMessages(page.request, chatId, 2);
    await openSidebar(page);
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

    const other = await guestContext(browser);
    const otherPage = await other.newPage();
    await otherPage.goto(`/chat/${chatId}`);
    await expect(otherPage.getByTestId("message-user")).toContainText(
      "Hello public"
    );
    await other.close();
  });

  test("editing a user message replaces the messages after it", async ({
    page,
  }) => {
    const chatId = await startChat(page, "Hello before edit");
    await waitForMessages(page.request, chatId, 2);
    await page.getByTestId("message-user").first().hover();
    await page.getByTestId("message-edit-button").first().click();
    const input = page.getByTestId("multimodal-input");
    await expect(input).toHaveValue("Hello before edit");
    await input.fill("What is the weather?");
    await page.getByTestId("send-button").click();
    await expect(page.getByTestId("message-assistant").first()).toContainText(
      "The weather in San Francisco is sunny"
    );
    await expect
      .poll(async () => {
        const json = await (
          await page.request.get(`/api/messages?chatId=${chatId}`)
        ).json();
        return json.messages.map((m: { parts: { text?: string }[] }) =>
          m.parts.map((p) => p.text ?? "").join("")
        );
      })
      .toEqual([
        "What is the weather?",
        "The weather in San Francisco is sunny and 72°F. ",
      ]);
  });

  test("deleting a chat from the sidebar removes it", async ({ page }) => {
    const chatId = await startChat(page, "Hello delete");
    await waitForMessages(page.request, chatId, 2);
    await openSidebar(page);
    const item = page.locator(`a[href$="/chat/${chatId}"]:visible`).first();
    await expect(item).toBeVisible();
    const row = page.locator("li", { has: item }).first();
    await row.hover();
    await row.locator("button").last().click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const confirm = page.getByRole("button", { name: "Continue" });
    if (await confirm.isVisible().catch(() => false)) {
      await confirm.click();
    }
    await expect
      .poll(async () => {
        const json = await (await page.request.get("/api/history")).json();
        return json.chats.some((c: { id: string }) => c.id === chatId);
      })
      .toBe(false);
  });

  test("another user's private chat does not show its messages", async ({
    browser,
  }) => {
    const owner = await guestContext(browser);
    const chatId = uuid();
    await sendChat(owner.request, { chatId, text: "Hello secret" });
    await waitForMessages(owner.request, chatId, 2);

    const other = await guestContext(browser);
    const page = await other.newPage();
    await page.goto(`/chat/${chatId}`);
    await expect(page.getByTestId("multimodal-input")).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page.getByText("Hello secret")).toHaveCount(0);
    await owner.close();
    await other.close();
  });

  test("attaching an image uploads it and shows a preview", async ({
    page,
  }) => {
    await page.goto("/");
    await page.locator("input[type=file][multiple]").setInputFiles({
      buffer: PNG_BYTES,
      mimeType: "image/png",
      name: "pixel.png",
    });
    const preview = page.getByTestId("input-attachment-preview");
    await expect(preview).toBeVisible();
    await expect(page.getByTestId("input-attachment-loader")).toHaveCount(0);
    await expect(preview.locator("img")).toHaveAttribute("alt", /pixel/);
  });

  test("the selected model persists across a reload of a chat", async ({
    page,
  }) => {
    const chatId = await startChat(page, "Hello model");
    await waitForMessages(page.request, chatId, 2);
    await page.getByTestId("model-selector").click();
    await page.getByRole("option", { name: /DeepSeek V3\.2/ }).click();
    await expect(page.getByTestId("model-selector")).toContainText(
      "DeepSeek V3.2"
    );
    await page.reload();
    await expect(page.getByTestId("model-selector")).toContainText(
      "DeepSeek V3.2"
    );
  });
});
