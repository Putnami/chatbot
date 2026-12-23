import { expect, test } from "@playwright/test";
import { generateRandomTestUser } from "../helpers";

// Characterization of registration, login and logout with credentials.

test.describe("Credentials authentication", () => {
  test("register, sign out, then log back in", async ({ page }) => {
    const user = generateRandomTestUser();
    user.email = `test-${crypto.randomUUID()}@playwright.com`;

    await page.goto("/register");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Sign up" }).click();

    await expect(page).toHaveURL("/", { timeout: 60_000 });
    await expect(page.getByTestId("user-email")).toHaveText(user.email, {
      timeout: 60_000,
    });

    // A signed-in regular user is sent away from /login and /register.
    await page.goto("/login");
    await expect(page).toHaveURL("/");
    await page.goto("/register");
    await expect(page).toHaveURL("/");

    // Sign out: back to a guest session.
    await page.getByTestId("user-nav-button").click();
    await page.getByTestId("user-nav-item-auth").click();
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 60_000,
    });

    // Log back in.
    await page.goto("/login");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/", { timeout: 60_000 });
    await expect(page.getByTestId("user-email")).toHaveText(user.email, {
      timeout: 60_000,
    });
  });

  // The auth pages render no toaster, so their error toasts are not visible:
  // a failed attempt leaves the user on the page, still a guest.
  test("registering an existing email does not sign in", async ({ page }) => {
    const email = `test-${crypto.randomUUID()}@playwright.com`;
    const password = "password-123";

    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page.getByTestId("user-email")).toHaveText(email, {
      timeout: 60_000,
    });

    await page.context().clearCookies();
    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign up" }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL("/register");
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 60_000,
    });
  });

  test("logging in with a wrong password does not sign in", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(`nobody-${Date.now()}@playwright.com`);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL("/login");
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 60_000,
    });
  });
});
