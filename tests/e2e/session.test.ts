import { expect, test } from "@playwright/test";
import { generateRandomTestUser } from "../helpers";
import {
  anonymousClient,
  baseURL,
  expectRedirect,
  guestClient,
  locationOf,
} from "../support/api";

// Guest sessions, the middleware's redirects, and the credentials flows.

test.describe("Middleware", () => {
  test("GET /ping answers pong without a session", async () => {
    const client = await anonymousClient();
    const response = await client.get("/ping", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(await response.text()).toBe("pong");
  });

  for (const path of ["/", "/chat/some-id", "/login", "/register"]) {
    test(`an anonymous visit to ${path} goes through the guest sign-in`, async () => {
      const client = await anonymousClient();
      const response = await client.get(path, { maxRedirects: 0 });
      expectRedirect(response);
      expect(locationOf(response)).toBe(
        `/api/auth/guest?redirectUrl=${encodeURIComponent(path)}`
      );
    });
  }

  test("the guest sign-in creates a session and returns to the page", async () => {
    const client = await anonymousClient();
    const signIn = await client.get("/api/auth/guest?redirectUrl=%2Fregister", {
      maxRedirects: 0,
    });
    expectRedirect(signIn);
    expect(locationOf(signIn)).toBe("/register");
    expect(signIn.headers()["set-cookie"]).toBeTruthy();
    const page = await client.get("/register", { maxRedirects: 0 });
    expect(page.status()).toBe(200);
    expect(page.headers()["content-type"]).toContain("text/html");
  });

  test("the guest sign-in ignores a redirect to another site", async () => {
    const client = await anonymousClient();
    const response = await client.get(
      "/api/auth/guest?redirectUrl=%2F%2Fevil.example%2Fx"
    );
    expect(response.status()).toBe(200);
    const url = new URL(response.url());
    expect(url.origin).toBe(new URL(baseURL).origin);
    expect(url.pathname).toBe("/");
  });

  test("the guest sign-in sends a visitor with a session home", async () => {
    const client = await guestClient();
    const response = await client.get("/api/auth/guest?redirectUrl=%2Flogin", {
      maxRedirects: 0,
    });
    expectRedirect(response);
    expect(locationOf(response)).toBe("/");
  });

  test("a guest may open the login and register pages", async () => {
    const client = await guestClient();
    const responses = await Promise.all(
      ["/login", "/register"].map((path) =>
        client.get(path, { maxRedirects: 0 })
      )
    );
    for (const response of responses) {
      expect(response.status()).toBe(200);
    }
  });
});

test.describe("Credentials", () => {
  test.beforeEach(async ({ context }) => {
    // Open the sidebar, where the signed-in user shows.
    await context.addCookies([
      { name: "sidebar_state", url: baseURL, value: "true" },
    ]);
  });

  test("a guest sees Guest in the sidebar", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest");
  });

  test("register, sign out, then sign in again", async ({ page, browser }) => {
    const user = generateRandomTestUser();
    user.email = `reg-${Date.now()}-${Math.random().toString(36).slice(2)}@playwright.com`;

    await page.goto("/register");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page).toHaveURL(`${baseURL}/`);
    await expect(page.getByTestId("user-email")).toHaveText(user.email);

    // A signed-in user is sent home from the auth pages.
    await page.goto("/login");
    await expect(page).toHaveURL(`${baseURL}/`);

    // Registering the same email again, or a wrong password, leaves the
    // visitor a guest (the auth pages mount no toaster: nothing else shows).
    const otherContext = await browser.newContext();
    await otherContext.addCookies([
      { name: "sidebar_state", url: baseURL, value: "true" },
    ]);
    const second = await otherContext.newPage();
    await second.goto("/register");
    await second.getByLabel("Email").fill(user.email);
    await second.getByLabel("Password").fill(user.password);
    await second.getByRole("button", { name: "Sign up" }).click();
    await second.waitForTimeout(2000);
    await expect(second).toHaveURL(`${baseURL}/register`);

    await second.goto("/login");
    await second.getByLabel("Email").fill(user.email);
    await second.getByLabel("Password").fill("wrong-password");
    await second.getByRole("button", { name: "Sign in" }).click();
    await second.waitForTimeout(2000);
    await expect(second).toHaveURL(`${baseURL}/login`);
    await second.goto("/");
    await expect(second.getByTestId("user-email")).toHaveText("Guest");
    await otherContext.close();

    // Sign out, back to a guest session.
    await page.getByTestId("user-nav-button").click();
    await expect(page.getByTestId("user-nav-item-auth")).toHaveText("Sign out");
    await page.getByTestId("user-nav-item-auth").click();
    await expect(page.getByTestId("user-email")).toHaveText("Guest");

    // Sign in.
    await page.goto("/login");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseURL}/`);
    await expect(page.getByTestId("user-email")).toHaveText(user.email);
  });
});
