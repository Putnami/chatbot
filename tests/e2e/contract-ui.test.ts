import { expect as baseExpect, type Page, test } from "@playwright/test";
import { generateRandomTestUser } from "../helpers";
import { BASE_URL, newGuest } from "../support/http";

// Characterization of user-visible flows the original suite does not cover:
// credentials auth, chat persistence, votes, visibility, message edit,
// attachments, model and theme persistence.

const expect = baseExpect.configure({ timeout: 20_000 });
const CHAT_URL = /\/chat\/([\w-]+)$/;
const GREETING = "Hello! How can I help you today?";
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64"
);

async function register(page: Page) {
  const user = generateRandomTestUser();
  user.email = `${crypto.randomUUID()}@playwright.com`;
  await page.goto("/register");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign up" }).click();
  // A registered user is sent off /register to the home page.
  await expect(page).toHaveURL("/");
  await page.goto("/");
  await expect(page.getByTestId("user-email")).toHaveText(user.email);
  return user;
}

async function openSidebar(page: Page) {
  await page
    .context()
    .addCookies([{ name: "sidebar_state", url: BASE_URL, value: "true" }]);
}

async function sendAndWait(page: Page, text: string) {
  await page.getByTestId("multimodal-input").fill(text);
  await page.getByTestId("send-button").click();
  await expect(page).toHaveURL(CHAT_URL, { timeout: 15_000 });
  await expect(page.getByTestId("message-assistant").last()).toContainText(
    /\S/,
    { timeout: 30_000 }
  );
  await expect(page.getByTestId("send-button")).toBeVisible({
    timeout: 30_000,
  });
  const match = page.url().match(CHAT_URL);
  return match?.[1] ?? "";
}

test.describe("Document", () => {
  test("has the app title and a guest user in the sidebar", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Next.js Chatbot Template");
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 15_000,
    });
  });
});

test.describe("Credentials auth", () => {
  // The first register on a cold Next.js dev server can lose its session
  // cookie while the server action compiles; one retry absorbs that.
  test.describe.configure({ retries: 1 });

  test("registers, is signed in, is kept off /login, signs out to a guest", async ({
    page,
  }) => {
    const user = await register(page);
    await expect(page).toHaveURL("/", { timeout: 15_000 });
    await expect(page.getByTestId("user-email")).toHaveText(user.email, {
      timeout: 15_000,
    });

    await page.goto("/login");
    await expect(page).toHaveURL("/");

    await page.getByTestId("user-nav-button").click();
    await expect(page.getByTestId("user-nav-item-auth")).toHaveText("Sign out");
    await page.getByTestId("user-nav-item-auth").click();
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 15_000,
    });
  });

  test("refuses an existing email on register", async ({ page, browser }) => {
    const user = await register(page);
    const other = await browser.newPage();
    await other.goto("/register");
    await other.getByLabel("Email").fill(user.email);
    await other.getByLabel("Password").fill(user.password);
    await other.getByRole("button", { name: "Sign up" }).click();
    // The auth pages have no toaster: the visible outcome is staying put.
    await other.waitForTimeout(2000);
    await expect(other).toHaveURL("/register");
    await other.goto("/");
    await expect(other.getByTestId("user-email")).toHaveText("Guest");
  });

  test("signs in with the right password, refuses a wrong one", async ({
    page,
    browser,
  }) => {
    const user = await register(page);
    const fresh = await browser.newPage();
    await fresh.goto("/login");
    await fresh.getByLabel("Email").fill(user.email);
    await fresh.getByLabel("Password").fill("wrong-password");
    await fresh.getByRole("button", { name: "Sign in" }).click();
    // The auth pages have no toaster: the visible outcome is staying put.
    await fresh.waitForTimeout(2000);
    await expect(fresh).toHaveURL("/login");

    await fresh.getByLabel("Email").fill(user.email);
    await fresh.getByLabel("Password").fill(user.password);
    await fresh.getByRole("button", { name: "Sign in" }).click();
    await expect(fresh).toHaveURL("/", { timeout: 15_000 });
    await expect(fresh.getByTestId("user-email")).toHaveText(user.email, {
      timeout: 15_000,
    });
  });

  test("a guest is offered to log in from the user menu", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 15_000,
    });
    await page.getByTestId("user-nav-button").click();
    await expect(page.getByTestId("user-nav-item-auth")).toHaveText(
      "Login to your account"
    );
    await page.getByTestId("user-nav-item-auth").click();
    await expect(page).toHaveURL("/login");
  });
});

test.describe("Chat persistence", () => {
  test("a sent chat is reloaded with its messages and listed in the sidebar", async ({
    page,
  }) => {
    await openSidebar(page);
    await page.goto("/");
    await sendAndWait(page, "Hello");
    await expect(page.getByTestId("message-assistant").last()).toContainText(
      GREETING
    );

    await page.reload();
    await expect(page.getByTestId("message-user").first()).toContainText(
      "Hello"
    );
    await expect(page.getByTestId("message-assistant").first()).toContainText(
      GREETING
    );
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("opening /chat/:id directly renders that chat", async ({
    page,
    browser,
  }) => {
    await page.goto("/");
    await sendAndWait(page, "Hello");
    const url = page.url();
    const second = await browser.newPage({
      storageState: await page.context().storageState(),
    });
    await second.goto(url);
    await expect(second.getByTestId("message-assistant").first()).toContainText(
      GREETING
    );
  });

  test("the new chat link resets to an empty chat", async ({ page }) => {
    await page.goto("/");
    await sendAndWait(page, "Hello");
    await page.goto("/");
    await expect(page.getByTestId("suggested-actions")).toBeVisible();
    await expect(page.getByTestId("message-user")).toHaveCount(0);
  });
});

test.describe("Votes", () => {
  test("upvotes and downvotes an assistant message", async ({ page }) => {
    await page.goto("/");
    await sendAndWait(page, "Hello");
    await page.getByTestId("message-assistant").last().hover();
    await page.getByTestId("message-upvote").last().click();
    await expect(page.getByText("Upvoted Response!")).toBeVisible();
    await page.getByTestId("message-downvote").last().click();
    await expect(page.getByText("Downvoted Response!")).toBeVisible();
  });
});

test.describe("Visibility", () => {
  test("making a chat public lets another user read it, read-only", async ({
    page,
  }) => {
    await openSidebar(page);
    await page.goto("/");
    const chatId = await sendAndWait(page, "Hello");
    await page.reload();

    const other = await newGuest();
    expect((await other.get(`/api/messages?chatId=${chatId}`)).status()).toBe(
      403
    );

    await page.getByTestId("visibility-selector").click();
    await page.getByTestId("visibility-selector-item-public").click();
    await expect(page.getByTestId("visibility-selector")).toContainText(
      "Public"
    );

    await expect
      .poll(async () =>
        (await other.get(`/api/messages?chatId=${chatId}`)).status()
      )
      .toBe(200);
    const body = await (
      await other.get(`/api/messages?chatId=${chatId}`)
    ).json();
    expect(body.isReadonly).toBe(true);
    expect(body.visibility).toBe("public");
  });
});

test.describe("Message edit", () => {
  test("editing a user message replaces it and the reply after it", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    const chatId = await sendAndWait(page, "Hello");

    await page.getByTestId("message-user").first().hover();
    await page.getByTestId("message-edit-button").first().click();
    await page.getByTestId("multimodal-input").fill("What is the weather");
    await page.getByTestId("send-button").click();
    await expect(page.getByTestId("message-assistant").last()).toContainText(
      "sunny",
      {
        timeout: 30_000,
      }
    );

    const state = await page.context().storageState();
    const ctx = await (await import("@playwright/test")).request.newContext({
      baseURL: new URL(page.url()).origin,
      storageState: state,
    });
    await expect
      .poll(async () => {
        const body = await (
          await ctx.get(`/api/messages?chatId=${chatId}`)
        ).json();
        return body.messages.map((m: { role: string }) => m.role).join(",");
      })
      .toBe("user,assistant");
    const body = await (await ctx.get(`/api/messages?chatId=${chatId}`)).json();
    expect(body.messages[0].parts[0].text).toBe("What is the weather");
    expect(request).toBeTruthy();
  });
});

test.describe("Attachments", () => {
  test("uploads an image, previews it and sends it with the message", async ({
    page,
  }) => {
    await page.goto("/");
    await page.locator("input[type='file'][multiple]").setInputFiles({
      buffer: PNG_1X1,
      mimeType: "image/png",
      name: "pixel.png",
    });
    const preview = page.getByTestId("input-attachment-preview");
    await expect(preview).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("input-attachment-loader")).toHaveCount(0, {
      timeout: 15_000,
    });
    await expect(preview.locator("img")).toHaveAttribute("src", /.+/);

    await sendAndWait(page, "Look at this");
    await expect(page.getByTestId("message-attachments").first()).toBeVisible();
  });
});

test.describe("Preferences", () => {
  test("the selected model is kept for the chat after a reload", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(async () => {
      if (!(await page.getByPlaceholder("Search models...").isVisible())) {
        await page.getByTestId("model-selector").click();
      }
      await page.getByPlaceholder("Search models...").fill("DeepSeek");
      await page
        .getByRole("option", { name: /DeepSeek V3\.2/ })
        .click({ timeout: 5000 });
      await expect(page.getByTestId("model-selector")).toContainText(
        "DeepSeek V3.2",
        {
          timeout: 2000,
        }
      );
    }).toPass({ timeout: 30_000 });
    await sendAndWait(page, "Hello");
    await page.reload();
    await expect(page.getByTestId("model-selector")).toContainText(
      "DeepSeek V3.2",
      {
        timeout: 15_000,
      }
    );
  });

  test("the theme toggle switches to dark and is kept after a reload", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 15_000,
    });
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await page.getByTestId("user-nav-button").click();
    await page.getByTestId("user-nav-item-theme").click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });
});
