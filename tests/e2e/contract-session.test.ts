import { expect, test } from "@playwright/test";
import { anonymous, newGuest } from "../contract";

// Characterization of the middleware and of the guest session.

test.describe("Middleware and guest session", () => {
  test("/ping answers pong without a session", async () => {
    const context = await anonymous();
    const response = await context.get("/ping", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(await response.text()).toBe("pong");
  });

  for (const path of ["/", "/chat/some-id", "/login", "/api/history"]) {
    test(`${path} without a session redirects to the guest sign-in`, async () => {
      const context = await anonymous();
      const response = await context.get(path, { maxRedirects: 0 });
      expect(response.status()).toBeGreaterThanOrEqual(300);
      expect(response.status()).toBeLessThan(400);
      const location = new URL(response.headers().location, "http://localhost");
      expect(location.pathname).toBe("/api/auth/guest");
      expect(location.searchParams.get("redirectUrl")).toBe(path);
    });
  }

  test("guest sign-in sets a session and redirects to redirectUrl", async () => {
    const context = await anonymous();
    const response = await context.get("/api/auth/guest?redirectUrl=/login", {
      maxRedirects: 0,
    });
    expect(response.status()).toBeGreaterThanOrEqual(300);
    expect(response.status()).toBeLessThan(400);
    expect(
      new URL(response.headers().location, "http://localhost").pathname
    ).toBe("/login");
    expect(response.headers()["set-cookie"]).toBeTruthy();

    // The session now opens protected routes without a redirect.
    const home = await context.get("/", { maxRedirects: 0 });
    expect(home.status()).toBe(200);
  });

  test("guest sign-in refuses an external redirectUrl", async () => {
    const context = await anonymous();
    const response = await context.get(
      "/api/auth/guest?redirectUrl=//evil.example.com",
      { maxRedirects: 0 }
    );
    expect(
      new URL(response.headers().location, "http://localhost").pathname
    ).toBe("/");
    expect(
      new URL(response.headers().location, "http://localhost").host
    ).not.toContain("evil");
  });

  test("a guest who already has a session is sent home by guest sign-in", async () => {
    const context = await newGuest();
    const response = await context.get("/api/auth/guest?redirectUrl=/login", {
      maxRedirects: 0,
    });
    expect(response.status()).toBeGreaterThanOrEqual(300);
    expect(response.status()).toBeLessThan(400);
    expect(
      new URL(response.headers().location, "http://localhost").pathname
    ).toBe("/");
  });

  test("a guest can open the login and register pages", async () => {
    const context = await newGuest();
    const responses = await Promise.all(
      ["/login", "/register"].map((path) =>
        context.get(path, { maxRedirects: 0 })
      )
    );
    for (const response of responses) {
      expect(response.status()).toBe(200);
    }
  });

  test("the browser lands on the chat as a guest", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL("/");
    await expect(page.getByTestId("multimodal-input")).toBeVisible();
    await expect(page.getByTestId("user-email")).toHaveText("Guest");
  });
});
