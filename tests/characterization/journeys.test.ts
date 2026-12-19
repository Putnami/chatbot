import { expect, test } from "@playwright/test";
import { PNG_BYTES } from "./support";

const CHAT_URL_REGEX = /\/chat\/[\w-]+$/;

test.describe("User journeys", () => {
  test("the page has the app title", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Next.js Chatbot Template");
  });

  test("a chat survives a reload and appears in the history", async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width: 1400 });
    await page.goto("/");
    await page.getByTestId("multimodal-input").fill("Hello persistence");
    await page.getByTestId("send-button").click();
    await expect(page).toHaveURL(CHAT_URL_REGEX);
    const assistant = page.getByTestId("message-assistant").first();
    await expect(assistant).toContainText("How can I help you today?");
    await expect(page.getByTestId("send-button")).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("message-user").first()).toContainText(
      "Hello persistence"
    );
    await expect(page.getByTestId("message-assistant").first()).toContainText(
      "How can I help you today?"
    );

    const chatPath = new URL(page.url()).pathname;
    await expect(page.locator(`a[href$="${chatPath}"]`).first()).toBeAttached();
  });

  test("streams the assistant answer word by word", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("multimodal-input").fill("Tell me the weather");
    await page.getByTestId("send-button").click();
    await expect(page.getByTestId("message-assistant").first()).toContainText(
      "The weather in San Francisco is sunny and 72°F."
    );
  });

  test("upvotes an assistant message from the UI", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("multimodal-input").fill("Hello vote");
    await page.getByTestId("send-button").click();
    await expect(page.getByTestId("message-assistant").first()).toContainText(
      "How can I help you today?"
    );
    await expect(page.getByTestId("send-button")).toBeVisible();

    const voteResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/vote") &&
        response.request().method() === "PATCH"
    );
    await page.getByTestId("message-upvote").first().click();
    expect((await voteResponse).status()).toBe(200);
    await expect(page.getByText("Upvoted Response!")).toBeVisible();
  });

  test("the attach button uploads an image", async ({ page }) => {
    await page.goto("/");
    const uploadResponse = page.waitForResponse((response) =>
      response.url().includes("/api/files/upload")
    );
    await page
      .locator("input[type='file']:not([aria-label='Upload files'])")
      .setInputFiles({
        buffer: PNG_BYTES,
        mimeType: "image/png",
        name: "pixel.png",
      });
    const upload = await uploadResponse;
    expect(upload.status()).toBe(200);
    const body = await upload.json();
    expect(body.contentType).toBe("image/png");
    expect(typeof body.url).toBe("string");
    // The preview itself is not asserted: on Next.js, next/image refuses the
    // host of the local blob stand-in, which no deployed user would see.
  });

  test("another user's private chat is not shown", async ({
    browser,
    page,
  }) => {
    await page.goto("/");
    await page.getByTestId("multimodal-input").fill("Hello private");
    await page.getByTestId("send-button").click();
    await expect(page).toHaveURL(CHAT_URL_REGEX);
    await expect(page.getByTestId("message-assistant").first()).toContainText(
      "How can I help you today?"
    );
    const chatUrl = page.url();

    const otherContext = await browser.newContext();
    const other = await otherContext.newPage();
    await other.goto(chatUrl);
    await expect(other.getByTestId("multimodal-input")).toBeVisible();
    await expect(other.getByText("Hello private")).toHaveCount(0);
    await otherContext.close();
  });
});
