import { expect, test } from "@playwright/test";
import { generateRandomTestUser } from "../helpers";
import { isRedirect, startGuestSession } from "./support";

test.describe("Middleware and guest session", () => {
  test("/ping answers pong without a session", async ({ request }) => {
    const response = await request.get("/ping", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(await response.text()).toBe("pong");
  });

  test("a visitor without a session is sent to the guest sign-in", async ({
    request,
  }) => {
    const response = await request.get("/", { maxRedirects: 0 });
    expect(isRedirect(response.status())).toBe(true);
    const location = new URL(
      response.headers().location ?? "",
      "http://localhost"
    );
    expect(location.pathname).toBe("/api/auth/guest");
    expect(location.searchParams.get("redirectUrl")).toBe("/");
  });

  test("the guest redirect keeps the requested path", async ({ request }) => {
    const response = await request.get("/chat/some-chat-id", {
      maxRedirects: 0,
    });
    expect(isRedirect(response.status())).toBe(true);
    const location = new URL(
      response.headers().location ?? "",
      "http://localhost"
    );
    expect(location.pathname).toBe("/api/auth/guest");
    expect(location.searchParams.get("redirectUrl")).toBe("/chat/some-chat-id");
  });

  test("API routes without a session redirect to the guest sign-in", async ({
    request,
  }) => {
    const response = await request.get("/api/history", { maxRedirects: 0 });
    expect(isRedirect(response.status())).toBe(true);
    const location = new URL(
      response.headers().location ?? "",
      "http://localhost"
    );
    expect(location.pathname).toBe("/api/auth/guest");
    expect(location.searchParams.get("redirectUrl")).toBe("/api/history");
  });

  test("the guest sign-in sets a session cookie and redirects back", async ({
    request,
  }) => {
    const response = await request.get("/api/auth/guest?redirectUrl=/login", {
      maxRedirects: 0,
    });
    expect(isRedirect(response.status())).toBe(true);
    const location = new URL(
      response.headers().location ?? "",
      "http://localhost"
    );
    expect(location.pathname).toBe("/login");
    const state = await request.storageState();
    expect(state.cookies.length).toBeGreaterThan(0);
  });

  test("the guest sign-in refuses an external redirect", async ({
    request,
  }) => {
    const response = await request.get(
      "/api/auth/guest?redirectUrl=//evil.example.com",
      { maxRedirects: 0 }
    );
    expect(isRedirect(response.status())).toBe(true);
    const location = new URL(
      response.headers().location ?? "",
      "http://localhost"
    );
    expect(location.hostname).toBe("localhost");
    expect(location.pathname).toBe("/");
  });

  test("an existing session skips the guest sign-in", async ({ request }) => {
    await startGuestSession(request);
    const response = await request.get("/api/auth/guest?redirectUrl=/login", {
      maxRedirects: 0,
    });
    expect(isRedirect(response.status())).toBe(true);
    const location = new URL(
      response.headers().location ?? "",
      "http://localhost"
    );
    expect(location.pathname).toBe("/");
  });

  test("a guest can open the login and register pages", async ({ request }) => {
    await startGuestSession(request);
    const responses = await Promise.all(
      ["/login", "/register"].map((path) =>
        request.get(path, { maxRedirects: 0 })
      )
    );
    for (const response of responses) {
      expect(response.status()).toBe(200);
    }
  });

  test("the home page shows the guest in the sidebar", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("multimodal-input")).toBeVisible();
    await page.setViewportSize({ height: 800, width: 1400 });
    await expect(page.getByTestId("user-email")).toContainText("Guest");
  });
});

test.describe("Registration and login", () => {
  test("register, then login and register redirect home", async ({ page }) => {
    const user = generateRandomTestUser();
    user.email = `reg-${Date.now()}-${Math.floor(Math.random() * 1e6)}@playwright.com`;

    await page.goto("/register");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page).toHaveURL("/");

    await page.goto("/login");
    await expect(page).toHaveURL("/");
    await page.goto("/register");
    await expect(page).toHaveURL("/");

    await expect(page.getByTestId("user-email")).toContainText(user.email);
  });

  test("registering an existing email fails", async ({ page }) => {
    const email = `dup-${Date.now()}-${Math.floor(Math.random() * 1e6)}@playwright.com`;
    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("secret-password");
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page).toHaveURL("/");

    await page.context().clearCookies();
    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("secret-password");
    const action = page.waitForResponse(
      (response) => response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Sign up" }).click();
    await action;
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL("/register");
    await page.goto("/");
    await page.setViewportSize({ height: 800, width: 1400 });
    await expect(page.getByTestId("user-email")).toContainText("Guest");
  });

  test("login with a wrong password fails", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("nobody-here@playwright.com");
    await page.getByLabel("Password").fill("wrong-password");
    const action = page.waitForResponse(
      (response) => response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Sign in" }).click();
    await action;
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL("/login");
  });

  test("a registered user can sign out and sign back in", async ({ page }) => {
    const email = `login-${Date.now()}-${Math.floor(Math.random() * 1e6)}@playwright.com`;
    const password = "secret-password";
    await page.setViewportSize({ height: 800, width: 1400 });
    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByTestId("user-email")).toContainText(email);

    await page.getByTestId("user-nav-button").click();
    await page.getByTestId("user-nav-item-auth").click();
    await expect(page.getByTestId("user-email")).toContainText("Guest");

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByTestId("user-email")).toContainText(email);
  });
});
