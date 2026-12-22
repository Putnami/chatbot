import { expect, type Page, test } from "@playwright/test";
import { baseURL } from "../support/api";

// User flows through the chat UI: history, reload, visibility, votes, edits,
// deletion. They cover the server actions through the UI that calls them.

const CHAT_URL = new RegExp(`^${baseURL}/chat/([\\w-]+)$`);

async function openSidebar(page: Page) {
  await page
    .context()
    .addCookies([{ name: "sidebar_state", url: baseURL, value: "true" }]);
}

async function sendAndWait(page: Page, text: string, answer: string) {
  await page.getByTestId("multimodal-input").fill(text);
  await page.getByTestId("send-button").click();
  await expect(page.locator("[data-role='assistant']").last()).toContainText(
    answer
  );
  await expect(page.getByTestId("send-button")).toBeVisible();
}

async function startChat(page: Page) {
  await page.goto("/");
  await sendAndWait(page, "Hello", "Hello! How can I help you today?");
  await expect(page).toHaveURL(CHAT_URL);
  return (CHAT_URL.exec(page.url()) as RegExpExecArray)[1];
}

test.describe("Chat flows", () => {
  test("a new chat shows in the history with its title, and reloads", async ({
    page,
  }) => {
    await openSidebar(page);
    const chatId = await startChat(page);
    const item = page.locator(`a[href$="/chat/${chatId}"]`);
    await expect(item).toContainText("Test Conversation");

    await page.reload();
    await expect(page.getByTestId("message-user").first()).toContainText(
      "Hello"
    );
    await expect(page.getByTestId("multimodal-input")).toBeVisible();

    // Opening it from the history of a new page.
    await page.goto("/");
    await page.locator(`a[href$="/chat/${chatId}"]`).click();
    await expect(page).toHaveURL(`${baseURL}/chat/${chatId}`);
    await expect(page.getByTestId("message-user").first()).toContainText(
      "Hello"
    );
  });

  test("a second message continues the same chat", async ({ page }) => {
    const chatId = await startChat(page);
    await sendAndWait(
      page,
      "What is the weather?",
      "The weather in San Francisco is sunny and 72°F."
    );
    await expect(page).toHaveURL(`${baseURL}/chat/${chatId}`);
    await expect(page.getByTestId("message-user")).toHaveCount(2);
    const body = await (
      await page.request.get(`/api/messages?chatId=${chatId}`)
    ).json();
    expect(body.messages).toHaveLength(4);
  });

  test("a public chat is readable by another visitor, a private one is not", async ({
    page,
    browser,
  }) => {
    // The header, with the visibility selector, shows with the sidebar open.
    await openSidebar(page);
    const chatId = await startChat(page);

    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await otherPage.goto(`/chat/${chatId}`);
    await expect(otherPage.getByTestId("multimodal-input")).toBeVisible();
    await expect(otherPage.getByTestId("message-user")).toHaveCount(0);

    await page.getByTestId("visibility-selector").click();
    await page.getByTestId("visibility-selector-item-public").click();
    await expect(page.getByTestId("visibility-selector")).toContainText(
      "Public"
    );
    await expect
      .poll(async () => {
        const res = await page.request.get(`/api/messages?chatId=${chatId}`);
        return (await res.json()).visibility;
      })
      .toBe("public");

    await otherPage.goto(`/chat/${chatId}`);
    await expect(otherPage.getByTestId("message-user").first()).toContainText(
      "Hello"
    );
    await expect(otherPage.getByTestId("multimodal-input")).toHaveCount(0);
    await other.close();
  });

  test("votes on an answer", async ({ page }) => {
    const chatId = await startChat(page);
    const assistant = page.locator("[data-role='assistant']").last();
    await assistant.hover();
    await page.getByTestId("message-upvote").click();
    await expect(page.getByText("Upvoted Response!")).toBeVisible();
    await expect
      .poll(async () =>
        (await page.request.get(`/api/vote?chatId=${chatId}`)).json()
      )
      .toEqual([expect.objectContaining({ isUpvoted: true })]);
    await expect(page.getByTestId("message-upvote")).toBeDisabled();

    await assistant.hover();
    await page.getByTestId("message-downvote").click();
    await expect(page.getByText("Downvoted Response!")).toBeVisible();
    await expect
      .poll(async () =>
        (await page.request.get(`/api/vote?chatId=${chatId}`)).json()
      )
      .toEqual([expect.objectContaining({ isUpvoted: false })]);
  });

  test("editing a message replaces it and the answers after it", async ({
    page,
  }) => {
    const chatId = await startChat(page);
    const user = page.getByTestId("message-user").first();
    await user.hover();
    await page.getByTestId("message-edit-button").click();
    await expect(page.getByTestId("multimodal-input")).toHaveValue("Hello");
    await sendAndWait(
      page,
      "What is the weather?",
      "The weather in San Francisco is sunny and 72°F."
    );
    await expect(page.getByTestId("message-user")).toHaveCount(1);
    await expect
      .poll(async () => {
        const res = await page.request.get(`/api/messages?chatId=${chatId}`);
        return (await res.json()).messages.map((m: { role: string }) => m.role);
      })
      .toEqual(["user", "assistant"]);
    const body = await (
      await page.request.get(`/api/messages?chatId=${chatId}`)
    ).json();
    expect(body.messages[0].parts[0].text).toBe("What is the weather?");
  });

  test("deletes a chat from the history", async ({ page }) => {
    await openSidebar(page);
    const chatId = await startChat(page);
    const item = page.locator(`a[href$="/chat/${chatId}"]`);
    await expect(item).toContainText("Test Conversation");
    await item.hover();
    await item
      .locator("xpath=..")
      .getByRole("button")
      .last()
      .click({ force: true });
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(`${baseURL}/`);
    await expect
      .poll(
        async () => (await (await page.request.get("/api/history")).json()).chats
      )
      .toEqual([]);
    // The list may refetch before the deletion lands (a race of the app on
    // Next.js too): pin the list a reload shows.
    await page.reload();
    await expect(page.getByText("Your conversations will appear here")).toBeVisible();
    await expect(item).toHaveCount(0);
  });
});
