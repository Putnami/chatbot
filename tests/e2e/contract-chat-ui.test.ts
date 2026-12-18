// Characterization tests: the chat as a user sees it, including the flows the
// Next.js app runs through server actions (visibility, message edit) and the
// file upload. Written against the Next.js app before its migration; the
// migrated app must pass them unchanged.
import { expect, type Page, test } from "@playwright/test";
import { BASE_URL, guestContext, PNG_BYTES } from "../support/api";

const CHAT_URL = /\/chat\/([0-9a-f-]{36})$/;

async function sendFirstMessage(page: Page, text: string) {
  await page.goto("/");
  await page.getByTestId("multimodal-input").fill(text);
  await page.getByTestId("send-button").click();
  await expect(page).toHaveURL(CHAT_URL, { timeout: 20_000 });
  const chatId = CHAT_URL.exec(page.url())?.[1] as string;
  return chatId;
}

/** Opens the sidebar, which the app remembers in the sidebar_state cookie. */
async function withSidebarOpen(page: Page) {
  await page
    .context()
    .addCookies([{ name: "sidebar_state", url: BASE_URL, value: "true" }]);
}

function assistantMessages(page: Page) {
  return page.getByTestId("message-assistant");
}

test.describe("Chat in the browser", () => {
  test("streams the mock answer and keeps the chat across a reload", async ({
    page,
  }) => {
    await sendFirstMessage(page, "Hello");
    await expect(assistantMessages(page).first()).toContainText(
      "Hello! How can I help you today?",
      { timeout: 20_000 }
    );

    await page.reload();
    await expect(page.getByTestId("message-user").first()).toContainText(
      "Hello"
    );
    await expect(assistantMessages(page).first()).toContainText(
      "Hello! How can I help you today?"
    );
  });

  test("lists the chat in the sidebar with its generated title", async ({
    page,
  }) => {
    const chatId = await sendFirstMessage(page, "Hello");
    await expect(assistantMessages(page).first()).toContainText("Hello!", {
      timeout: 20_000,
    });
    await withSidebarOpen(page);
    await page.reload();
    const link = page.locator(`a[href$="/chat/${chatId}"]`).first();
    await expect(link).toBeVisible({ timeout: 20_000 });
    await expect(link).toContainText("Test Conversation");
  });

  test("a suggested action sends its text", async ({ page }) => {
    await page.goto("/");
    await page
      .getByRole("button", { name: "What is the weather in San Francisco?" })
      .click();
    await expect(page).toHaveURL(CHAT_URL, { timeout: 20_000 });
    await expect(assistantMessages(page).first()).toContainText(
      "The weather in San Francisco is sunny and 72°F.",
      { timeout: 20_000 }
    );
  });

  test("upvotes an answer", async ({ page }) => {
    const chatId = await sendFirstMessage(page, "Hello");
    await expect(assistantMessages(page).first()).toContainText("Hello!", {
      timeout: 20_000,
    });
    await page.getByTestId("message-upvote").first().click();
    await expect(page.getByText("Upvoted Response!")).toBeVisible();
    await expect(page.getByTestId("message-upvote").first()).toBeDisabled();

    const votes = await page.request.get(`/api/vote?chatId=${chatId}`);
    expect(await votes.json()).toEqual([
      expect.objectContaining({ chatId, isUpvoted: true }),
    ]);
  });

  test("makes a chat public, then another user reads it", async ({
    page,
    browser,
  }) => {
    await withSidebarOpen(page);
    const chatId = await sendFirstMessage(page, "Hello");
    await expect(assistantMessages(page).first()).toContainText("Hello!", {
      timeout: 20_000,
    });

    const other = await guestContext();
    const before = await other.get(`/api/messages?chatId=${chatId}`);
    expect(before.status()).toBe(403);

    await page.getByTestId("visibility-selector").first().click();
    await page.getByTestId("visibility-selector-item-public").click();

    await expect
      .poll(
        async () =>
          (await other.get(`/api/messages?chatId=${chatId}`)).status(),
        { timeout: 15_000 }
      )
      .toBe(200);

    const reader = await browser.newPage();
    await reader.goto(`/chat/${chatId}`);
    await expect(reader.getByTestId("message-assistant").first()).toContainText(
      "Hello! How can I help you today?",
      { timeout: 20_000 }
    );
    await reader.close();
  });

  test("editing a message replaces it and the answers after it", async ({
    page,
  }) => {
    const chatId = await sendFirstMessage(page, "Hello");
    await expect(assistantMessages(page).first()).toContainText("Hello!", {
      timeout: 20_000,
    });

    const userMessage = page.getByTestId("message-user").first();
    await userMessage.hover();
    await page.getByTestId("message-edit-button").first().click();
    const input = page.getByTestId("multimodal-input");
    await expect(input).toHaveValue("Hello");
    await input.fill("What is the weather?");
    await page.getByTestId("send-button").click();

    await expect(assistantMessages(page).last()).toContainText(
      "The weather in San Francisco is sunny",
      { timeout: 20_000 }
    );

    await expect
      .poll(
        async () => {
          const data = await (
            await page.request.get(`/api/messages?chatId=${chatId}`)
          ).json();
          return data.messages.map(
            (m: { role: string; parts: { text?: string }[] }) =>
              `${m.role}:${m.parts.map((p) => p.text ?? "").join("")}`
          );
        },
        { timeout: 15_000 }
      )
      .toEqual([
        "user:What is the weather?",
        "assistant:The weather in San Francisco is sunny and 72°F. ",
      ]);
  });

  test("deletes a chat from the sidebar", async ({ page }) => {
    const chatId = await sendFirstMessage(page, "Hello");
    await expect(assistantMessages(page).first()).toContainText("Hello!", {
      timeout: 20_000,
    });
    await withSidebarOpen(page);
    await page.reload();
    const item = page
      .locator('[data-sidebar="menu-item"]')
      .filter({ has: page.locator(`a[href$="/chat/${chatId}"]`) });
    await expect(item).toBeVisible({ timeout: 20_000 });
    await item.hover();
    await item.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Chat deleted")).toBeVisible();

    // The toast is optimistic: the deletion request may still be in flight.
    await expect
      .poll(async () => {
        const history = await (await page.request.get("/api/history")).json();
        return history.chats.map((c: { id: string }) => c.id);
      })
      .not.toContain(chatId);
  });

  test("attaches an image and sends it with the message", async ({ page }) => {
    await page.goto("/");
    await page.locator("input[type=file][multiple]").setInputFiles({
      buffer: PNG_BYTES,
      mimeType: "image/png",
      name: "dot.png",
    });
    await expect(page.getByTestId("input-attachment-preview")).toBeVisible({
      timeout: 20_000,
    });
    await page.getByTestId("multimodal-input").fill("Look at this");
    await page.getByTestId("send-button").click();
    await expect(page).toHaveURL(CHAT_URL, { timeout: 20_000 });
    const chatId = CHAT_URL.exec(page.url())?.[1] as string;

    await expect
      .poll(
        async () => {
          const data = await (
            await page.request.get(`/api/messages?chatId=${chatId}`)
          ).json();
          return data.messages[0]?.parts ?? [];
        },
        { timeout: 20_000 }
      )
      .toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            mediaType: "image/png",
            type: "file",
            url: expect.any(String),
          }),
          expect.objectContaining({ text: "Look at this", type: "text" }),
        ])
      );
  });
});
