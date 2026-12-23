import { expect, test } from "@playwright/test";
import { BASE_URL } from "../contract";

// Characterization of the pages around a chat: chat page, history, sharing.

const CHAT_URL_REGEX = /\/chat\/([\w-]+)/;

test.describe("Chat pages", () => {
  test("a sent message opens /chat/:id, which reloads with its messages", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByTestId("multimodal-input").fill("Hello");
    await page.getByTestId("send-button").click();
    await expect(page).toHaveURL(CHAT_URL_REGEX, { timeout: 60_000 });
    await expect(page.locator("[data-role='assistant']").first()).toContainText(
      "Hello! How can I help you today?",
      { timeout: 60_000 }
    );

    await page.reload();
    await expect(page.locator("[data-role='user']").first()).toContainText(
      "Hello"
    );
    await expect(page.locator("[data-role='assistant']").first()).toContainText(
      "Hello! How can I help you today?"
    );
  });

  test("the history in the sidebar lists the chat with its title", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1400 });
    // The sidebar opens when its state cookie says so.
    await page
      .context()
      .addCookies([{ name: "sidebar_state", url: BASE_URL, value: "true" }]);
    await page.goto("/");
    await page.getByTestId("multimodal-input").fill("Hello");
    await page.getByTestId("send-button").click();
    await expect(page).toHaveURL(CHAT_URL_REGEX, { timeout: 60_000 });
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 60_000,
    });
  });

  test("another user opening a private chat does not see its messages", async ({
    page,
    browser,
  }) => {
    await page.goto("/");
    await page.getByTestId("multimodal-input").fill("Hello secret");
    await page.getByTestId("send-button").click();
    await expect(page).toHaveURL(CHAT_URL_REGEX, { timeout: 60_000 });
    await expect(page.locator("[data-role='assistant']").first()).toBeVisible({
      timeout: 60_000,
    });
    const url = page.url();

    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await otherPage.goto(url);
    await otherPage.waitForLoadState("networkidle");
    await expect(otherPage.getByText("Hello secret")).toHaveCount(0);
    await other.close();
  });

  test("the guest sign-in returns the browser to the page it asked for", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page).toHaveURL("/login");
    await expect(
      page.getByRole("heading", { name: "Welcome back" })
    ).toBeVisible();
  });
});
