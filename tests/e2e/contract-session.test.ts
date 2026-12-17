// Characterization tests: the guest session, the redirects of the middleware
// and the sign-up, sign-in and sign-out flows. Written against the Next.js app
// before its migration; the migrated app must pass them unchanged.
import { expect, test } from "@playwright/test";
import { anonymousContext, expectRedirect, guestContext } from "../support/api";

const GUEST_REDIRECT = /^\/api\/auth\/guest\?redirectUrl=/;

test.describe("Middleware", () => {
  test("/ping answers pong without a session", async () => {
    const ctx = await anonymousContext();
    const res = await ctx.get("/ping");
    expect(res.status()).toBe(200);
    expect(await res.text()).toBe("pong");
  });

  test("a page without a session redirects to the guest sign-in", async () => {
    const ctx = await anonymousContext();
    expectRedirect(await ctx.get("/"), "/api/auth/guest?redirectUrl=%2F");
    expectRedirect(
      await ctx.get("/chat/123e4567-e89b-12d3-a456-426614174000"),
      "/api/auth/guest?redirectUrl=%2Fchat%2F123e4567-e89b-12d3-a456-426614174000"
    );
    expectRedirect(
      await ctx.get("/login"),
      "/api/auth/guest?redirectUrl=%2Flogin"
    );
  });

  test("an API route without a session redirects to the guest sign-in", async () => {
    const ctx = await anonymousContext();
    const target = expectRedirect(await ctx.get("/api/history"));
    expect(target).toMatch(GUEST_REDIRECT);
    expect(target).toBe("/api/auth/guest?redirectUrl=%2Fapi%2Fhistory");
  });

  test("a page with a session is served", async () => {
    const ctx = await guestContext();
    const res = await ctx.get("/");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/html");
  });
});

test.describe("Guest session", () => {
  test("the guest sign-in sets a session and redirects to redirectUrl", async () => {
    const ctx = await anonymousContext();
    expectRedirect(
      await ctx.get("/api/auth/guest?redirectUrl=%2Fchat%2Fabc"),
      "/chat/abc"
    );
    const { cookies } = await ctx.storageState();
    expect(cookies.length).toBeGreaterThan(0);
    const page = await ctx.get("/");
    expect(page.status()).toBe(200);
  });

  test("the guest sign-in refuses an external redirectUrl", async () => {
    const ctx = await anonymousContext();
    expectRedirect(
      await ctx.get("/api/auth/guest?redirectUrl=%2F%2Fevil.example.com"),
      "/"
    );
    const other = await anonymousContext();
    expectRedirect(
      await other.get(
        "/api/auth/guest?redirectUrl=https%3A%2F%2Fevil.example.com"
      ),
      "/"
    );
  });

  test("the guest sign-in with a session redirects home", async () => {
    const ctx = await guestContext();
    expectRedirect(
      await ctx.get("/api/auth/guest?redirectUrl=%2Fchat%2Fabc"),
      "/"
    );
  });

  test("each guest is a different user", async () => {
    const a = await guestContext();
    const b = await guestContext();
    const chatId = crypto.randomUUID();
    const created = await a.post("/api/chat", {
      data: {
        id: chatId,
        message: {
          id: crypto.randomUUID(),
          parts: [{ text: "Hello", type: "text" }],
          role: "user",
        },
        selectedChatModel: "moonshotai/kimi-k2.5",
        selectedVisibilityType: "private",
      },
    });
    expect(created.status()).toBe(200);
    await created.text();
    const res = await b.get(`/api/messages?chatId=${chatId}`);
    expect(res.status()).toBe(403);
  });

  test("a guest can open the login and register pages", async () => {
    const ctx = await guestContext();
    expect((await ctx.get("/login")).status()).toBe(200);
    expect((await ctx.get("/register")).status()).toBe(200);
  });

  test("the browser lands on the chat as a guest", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL("/");
    await expect(page.getByTestId("multimodal-input")).toBeVisible();
    await expect(await openUserNav(page)).toHaveText("Guest");
  });
});

function newCredentials() {
  return {
    email: `user-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`,
    password: `pw-${crypto.randomUUID()}`,
  };
}

async function register(
  page: import("@playwright/test").Page,
  email: string,
  password: string
) {
  await page.goto("/register");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
}

async function openUserNav(page: import("@playwright/test").Page) {
  const button = page.getByTestId("user-nav-button");
  await expect(button).toBeVisible({ timeout: 20_000 });
  return button;
}

/** Whether the browser's session is a guest's: a guest may open /login. */
async function expectGuestSession(page: import("@playwright/test").Page) {
  const res = await page.request.get("/login", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
}

/** The auth pages show no toast; a failed submission leaves the page as is. */
async function expectSubmissionRefused(
  page: import("@playwright/test").Page,
  path: string
) {
  await page.waitForTimeout(3000);
  await expect(page).toHaveURL(path);
  await expectGuestSession(page);
}

test.describe("Accounts", () => {
  test("a guest registers, is signed in and lands home", async ({ page }) => {
    const { email, password } = newCredentials();
    await register(page, email, password);
    await expect(page).toHaveURL("/", { timeout: 15_000 });
    await expect(await openUserNav(page)).toHaveText(email);

    // A signed-in user is sent home from the login and register pages.
    const login = await page.request.get("/login", { maxRedirects: 0 });
    expectRedirect(login, "/");
    const reg = await page.request.get("/register", { maxRedirects: 0 });
    expectRedirect(reg, "/");
  });

  test("registering an existing email fails", async ({ page, browser }) => {
    const { email, password } = newCredentials();
    await register(page, email, password);
    await expect(page).toHaveURL("/", { timeout: 15_000 });

    const other = await browser.newPage();
    await register(other, email, password);
    await expectSubmissionRefused(other, "/register");
    await other.close();
  });

  test("registering an invalid email or a short password fails", async ({
    page,
  }) => {
    await page.goto("/register");
    await page.getByLabel("Email").fill(`user-${Date.now()}@example.com`);
    await page.getByLabel("Password").fill("abc");
    await page.getByRole("button", { name: "Sign up" }).click();
    await expectSubmissionRefused(page, "/register");
  });

  test("signing in with a wrong password fails", async ({ page, browser }) => {
    const { email, password } = newCredentials();
    await register(page, email, password);
    await expect(page).toHaveURL("/", { timeout: 15_000 });

    const other = await browser.newPage();
    await other.goto("/login");
    await other.getByLabel("Email").fill(email);
    await other.getByLabel("Password").fill("wrong-password");
    await other.getByRole("button", { name: "Sign in" }).click();
    await expectSubmissionRefused(other, "/login");
    await other.close();
  });

  test("a user signs out, then signs in again", async ({ page, browser }) => {
    const { email, password } = newCredentials();
    await register(page, email, password);
    await expect(page).toHaveURL("/", { timeout: 15_000 });
    await (await openUserNav(page)).click();
    await expect(page.getByTestId("user-nav-item-auth")).toHaveText("Sign out");
    await page.getByTestId("user-nav-item-auth").click();

    // Signed out, the next page is served to a new guest.
    await expect(await openUserNav(page)).toHaveText("Guest", {
      timeout: 15_000,
    });
    await expectGuestSession(page);

    const other = await browser.newPage();
    await other.goto("/login");
    await other.getByLabel("Email").fill(email);
    await other.getByLabel("Password").fill(password);
    await other.getByRole("button", { name: "Sign in" }).click();
    await expect(other).toHaveURL("/", { timeout: 15_000 });
    await expect(await openUserNav(other)).toHaveText(email);
    await other.close();
  });

  test("a guest's user menu offers to log in", async ({ page }) => {
    await page.goto("/");
    await (await openUserNav(page)).click();
    await expect(page.getByTestId("user-nav-item-auth")).toHaveText(
      "Login to your account"
    );
    await page.getByTestId("user-nav-item-auth").click();
    await expect(page).toHaveURL("/login");
  });
});
