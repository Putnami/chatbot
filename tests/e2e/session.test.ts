import { expect, test } from "@playwright/test";
import {
  BASE_URL,
  guestContext,
  isRedirect,
  locationPath,
  registeredContext,
} from "../oracle";

test.describe("Oracle: guest session and middleware redirects", () => {
  test("GET /ping answers pong without a session", async ({ playwright }) => {
    const request = await playwright.request.newContext({ baseURL: BASE_URL });
    const response = await request.get("/ping");
    expect(response.status()).toBe(200);
    expect(await response.text()).toBe("pong");
    await request.dispose();
  });

  for (const path of ["/", "/chat/abc-123", "/login", "/register"]) {
    test(`GET ${path} without a session redirects to the guest sign-in`, async ({
      playwright,
    }) => {
      const request = await playwright.request.newContext({
        baseURL: BASE_URL,
      });
      const response = await request.get(path, { maxRedirects: 0 });
      expect(isRedirect(response)).toBe(true);
      expect(locationPath(response)).toBe(
        `/api/auth/guest?redirectUrl=${encodeURIComponent(path)}`
      );
      await request.dispose();
    });
  }

  test("an API route without a session redirects to the guest sign-in", async ({
    playwright,
  }) => {
    const request = await playwright.request.newContext({ baseURL: BASE_URL });
    const response = await request.get("/api/history", { maxRedirects: 0 });
    expect(isRedirect(response)).toBe(true);
    expect(locationPath(response)).toBe(
      "/api/auth/guest?redirectUrl=%2Fapi%2Fhistory"
    );
    await request.dispose();
  });

  test("the guest sign-in sets a session and redirects to redirectUrl", async ({
    playwright,
  }) => {
    const request = await playwright.request.newContext({ baseURL: BASE_URL });
    const response = await request.get(
      "/api/auth/guest?redirectUrl=%2Fchat%2Fxyz",
      { maxRedirects: 0 }
    );
    expect(isRedirect(response)).toBe(true);
    expect(locationPath(response)).toBe("/chat/xyz");
    const state = await request.storageState();
    expect(state.cookies.length).toBeGreaterThan(0);

    const home = await request.get("/", { maxRedirects: 0 });
    expect(home.status()).toBe(200);
    await request.dispose();
  });

  test("the guest sign-in refuses an external redirectUrl", async ({
    playwright,
  }) => {
    const request = await playwright.request.newContext({ baseURL: BASE_URL });
    const response = await request.get(
      "/api/auth/guest?redirectUrl=%2F%2Fevil.example.com",
      { maxRedirects: 0 }
    );
    expect(isRedirect(response)).toBe(true);
    expect(locationPath(response)).toBe("/");
    await request.dispose();
  });

  test("the guest sign-in with a session already redirects home", async ({
    browser,
  }) => {
    const context = await guestContext(browser);
    const response = await context.request.get(
      "/api/auth/guest?redirectUrl=%2Fchat%2Fxyz",
      { maxRedirects: 0 }
    );
    expect(isRedirect(response)).toBe(true);
    expect(locationPath(response)).toBe("/");
    await context.close();
  });

  test("a guest can open /login and /register", async ({ browser }) => {
    const context = await guestContext(browser);
    const responses = await Promise.all(
      ["/login", "/register"].map((path) =>
        context.request.get(path, { maxRedirects: 0 })
      )
    );
    for (const response of responses) {
      expect(response.status()).toBe(200);
    }
    await context.close();
  });

  test("a guest is shown as Guest in the sidebar", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest");
  });

  test("a signed-in user opening /login or /register is redirected home", async ({
    browser,
  }) => {
    const { context } = await registeredContext(browser);
    const responses = await Promise.all(
      ["/login", "/register"].map((path) =>
        context.request.get(path, { maxRedirects: 0 })
      )
    );
    for (const response of responses) {
      expect(isRedirect(response)).toBe(true);
      expect(locationPath(response)).toBe("/");
    }
    await context.close();
  });
});
