import { expect, test } from "@playwright/test";
import {
  BASE_URL,
  guestClient,
  newClient,
  REDIRECT_STATUSES,
  uniqueEmail,
} from "./helpers";

test.describe("Session gate (middleware)", () => {
  test("/ping answers pong without a session", async () => {
    const client = await newClient();
    const response = await client.get("/ping", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(await response.text()).toBe("pong");
  });

  for (const path of ["/", "/chat/some-id", "/login", "/register"]) {
    test(`${path} without a session redirects to the guest sign-in`, async () => {
      const client = await newClient();
      const response = await client.get(path, { maxRedirects: 0 });
      expect(REDIRECT_STATUSES).toContain(response.status());
      const location = new URL(response.headers().location ?? "", BASE_URL);
      expect(location.pathname).toBe("/api/auth/guest");
      expect(location.searchParams.get("redirectUrl")).toBe(path);
    });
  }

  for (const path of ["/api/history", "/api/vote?chatId=x", "/api/models"]) {
    test(`${path} without a session redirects to the guest sign-in`, async () => {
      const client = await newClient();
      const response = await client.get(path, { maxRedirects: 0 });
      expect(REDIRECT_STATUSES).toContain(response.status());
      const location = new URL(response.headers().location ?? "", BASE_URL);
      expect(location.pathname).toBe("/api/auth/guest");
    });
  }

  test("the browser lands on the page it asked for, as a guest", async ({
    page,
  }) => {
    await page.goto("/chat/does-not-exist-yet");
    await expect(page).toHaveURL(/\/chat\/does-not-exist-yet$/);
    const cookies = await page.context().cookies();
    expect(cookies.length).toBeGreaterThan(0);
  });
});

test.describe("Guest session", () => {
  test("guest sign-in sets a session and redirects to redirectUrl", async () => {
    const client = await newClient();
    const response = await client.get(
      "/api/auth/guest?redirectUrl=%2Fchat%2Fabc",
      { maxRedirects: 0 }
    );
    expect(REDIRECT_STATUSES).toContain(response.status());
    const location = new URL(response.headers().location ?? "", BASE_URL);
    expect(location.pathname).toBe("/chat/abc");
    expect(response.headers()["set-cookie"]).toBeTruthy();

    const home = await client.get("/", { maxRedirects: 0 });
    expect(home.status()).toBe(200);
  });

  test("guest sign-in refuses an open redirect", async () => {
    const client = await newClient();
    const response = await client.get(
      "/api/auth/guest?redirectUrl=%2F%2Fevil.example.com",
      { maxRedirects: 0 }
    );
    expect(REDIRECT_STATUSES).toContain(response.status());
    const location = new URL(response.headers().location ?? "", BASE_URL);
    expect(location.host).toBe(new URL(BASE_URL).host);
    expect(location.pathname).toBe("/");
  });

  test("guest sign-in with a session already redirects home", async () => {
    const client = await guestClient();
    const response = await client.get(
      "/api/auth/guest?redirectUrl=%2Fchat%2Fabc",
      { maxRedirects: 0 }
    );
    expect(REDIRECT_STATUSES).toContain(response.status());
    const location = new URL(response.headers().location ?? "", BASE_URL);
    expect(location.pathname).toBe("/");
  });

  test("a guest can open the login and register pages", async () => {
    const client = await guestClient();
    const responses = await Promise.all(
      ["/login", "/register"].map((path) =>
        client.get(path, { maxRedirects: 0 })
      )
    );
    expect(responses.map((response) => response.status())).toEqual([200, 200]);
  });

  test("the sidebar shows a guest as Guest", async ({ page, context }) => {
    await context.addCookies([
      { name: "sidebar_state", url: BASE_URL, value: "true" },
    ]);
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest");
  });
});

// The auth pages render no toaster: their toasts are never visible, so these
// tests pin what a user does see, the page they end up on and the sidebar.
async function register(
  page: import("@playwright/test").Page,
  email: string,
  password = "password123"
) {
  await page.goto(`${BASE_URL}/register`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
}

test.describe("Register and login", () => {
  test("register creates an account and signs the user in", async ({
    page,
    context,
  }) => {
    await context.addCookies([
      { name: "sidebar_state", url: BASE_URL, value: "true" },
    ]);
    const email = uniqueEmail();
    await register(page, email);
    await expect(page).toHaveURL(`${BASE_URL}/`);
    await expect(page.getByTestId("user-email")).toHaveText(email);

    // A signed-in user is sent away from the auth pages.
    await page.goto("/login");
    await expect(page).toHaveURL(`${BASE_URL}/`);
    await page.goto("/register");
    await expect(page).toHaveURL(`${BASE_URL}/`);
  });

  test("register refuses an existing email", async ({ page, browser }) => {
    const email = uniqueEmail();
    await register(page, email);
    await expect(page).toHaveURL(`${BASE_URL}/`);

    const other = await browser.newContext();
    await other.addCookies([
      { name: "sidebar_state", url: BASE_URL, value: "true" },
    ]);
    const second = await other.newPage();
    await register(second, email, "another-password");
    await second.waitForTimeout(2000);
    await expect(second).toHaveURL(`${BASE_URL}/register`);
    await second.goto(`${BASE_URL}/`);
    await expect(second.getByTestId("user-email")).toHaveText("Guest");
    await other.close();
  });

  test("register refuses a short password", async ({ page, context }) => {
    await context.addCookies([
      { name: "sidebar_state", url: BASE_URL, value: "true" },
    ]);
    await register(page, uniqueEmail(), "123");
    await page.waitForTimeout(2000);
    await expect(page).toHaveURL(`${BASE_URL}/register`);
    await page.goto(`${BASE_URL}/`);
    await expect(page.getByTestId("user-email")).toHaveText("Guest");
  });

  test("login with good credentials signs in, bad ones are refused", async ({
    browser,
  }) => {
    const email = uniqueEmail();
    const registerContext = await browser.newContext();
    const registerPage = await registerContext.newPage();
    await register(registerPage, email);
    await expect(registerPage).toHaveURL(`${BASE_URL}/`);
    await registerContext.close();

    const context = await browser.newContext();
    await context.addCookies([
      { name: "sidebar_state", url: BASE_URL, value: "true" },
    ]);
    const page = await context.newPage();
    await page.goto(`${BASE_URL}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForTimeout(2000);
    await expect(page).toHaveURL(`${BASE_URL}/login`);

    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("password123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/`);
    await expect(page.getByTestId("user-email")).toHaveText(email);
    await context.close();
  });

  test("a registered user keeps their chats across sign-ins", async ({
    browser,
  }) => {
    const email = uniqueEmail();
    const first = await browser.newContext();
    const page = await first.newPage();
    await register(page, email);
    await expect(page).toHaveURL(`${BASE_URL}/`);
    const sent = await page.request.post(`${BASE_URL}/api/chat`, {
      data: {
        id: crypto.randomUUID(),
        message: {
          id: crypto.randomUUID(),
          parts: [{ text: "Hello", type: "text" }],
          role: "user",
        },
        selectedChatModel: "moonshotai/kimi-k2.5",
        selectedVisibilityType: "private",
      },
    });
    await sent.text();
    await first.close();

    const second = await browser.newContext();
    const login = await second.newPage();
    await login.goto(`${BASE_URL}/login`);
    await login.getByLabel("Email").fill(email);
    await login.getByLabel("Password").fill("password123");
    await login.getByRole("button", { name: "Sign in" }).click();
    await expect(login).toHaveURL(`${BASE_URL}/`);
    const history = await (
      await login.request.get(`${BASE_URL}/api/history`)
    ).json();
    expect(history.chats).toHaveLength(1);
    await second.close();
  });

  test("sign out returns to a guest session", async ({ page, context }) => {
    await context.addCookies([
      { name: "sidebar_state", url: BASE_URL, value: "true" },
    ]);
    const email = uniqueEmail();
    await register(page, email);
    await expect(page.getByTestId("user-email")).toHaveText(email);

    await page.getByTestId("user-nav-button").click();
    await page.getByTestId("user-nav-item-auth").click();
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 30_000,
    });
  });
});
