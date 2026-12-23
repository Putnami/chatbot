import { expect, type Page, test } from "@playwright/test";
import { generateRandomTestUser } from "../helpers";

// Characterization of registration, login and logout with credentials.
//
// After a successful sign-up or sign-in, the Next.js app updates the client
// session asynchronously: the sidebar may keep showing "Guest" until the next
// page load. What a user reliably sees is that they are signed in once the
// page loads again, so the tests check that.

async function isSignedInAsRegularUser(page: Page) {
  // A signed-in regular user is sent away from /login.
  const response = await page.request.get("/login", { maxRedirects: 0 });
  return response.status() >= 300 && response.status() < 400;
}

async function expectSignedIn(page: Page, email: string) {
  await expect
    .poll(() => isSignedInAsRegularUser(page), { timeout: 60_000 })
    .toBe(true);
  await page.goto("/");
  await expect(page.getByTestId("user-email")).toHaveText(email, {
    timeout: 60_000,
  });
}

async function submit(page: Page, path: string, email: string, password: string) {
  await page.goto(path);
  // Submitting before the page hydrates would post a plain HTML form.
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page
    .getByRole("button", { name: path === "/login" ? "Sign in" : "Sign up" })
    .click();
}

test.describe("Credentials authentication", () => {
  test("register, sign out, then log back in", async ({ page }) => {
    const user = generateRandomTestUser();
    user.email = `test-${crypto.randomUUID()}@playwright.com`;

    await submit(page, "/register", user.email, user.password);
    await expectSignedIn(page, user.email);

    // A signed-in regular user is sent away from /login and /register.
    await page.goto("/login");
    await expect(page).toHaveURL("/");
    await page.goto("/register");
    await expect(page).toHaveURL("/");

    // Sign out: back to a guest session.
    await page.getByTestId("user-nav-button").click();
    await expect(page.getByTestId("user-nav-item-auth")).toHaveText(
      "Sign out"
    );
    await page.getByTestId("user-nav-item-auth").click();
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 60_000,
    });
    expect(await isSignedInAsRegularUser(page)).toBe(false);

    // Log back in.
    await submit(page, "/login", user.email, user.password);
    await expectSignedIn(page, user.email);
  });

  // The auth pages render no toaster, so their error toasts are not visible:
  // a failed attempt leaves the user on the page, still a guest.
  test("registering an existing email does not sign in", async ({ page }) => {
    const email = `test-${crypto.randomUUID()}@playwright.com`;
    const password = "password-123";

    await submit(page, "/register", email, password);
    await expectSignedIn(page, email);

    await page.context().clearCookies();
    await submit(page, "/register", email, password);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL("/register");
    expect(await isSignedInAsRegularUser(page)).toBe(false);
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 60_000,
    });
  });

  test("logging in with a wrong password does not sign in", async ({
    page,
  }) => {
    await submit(
      page,
      "/login",
      `nobody-${Date.now()}@playwright.com`,
      "wrong-password"
    );
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL("/login");
    expect(await isSignedInAsRegularUser(page)).toBe(false);
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 60_000,
    });
  });
});
