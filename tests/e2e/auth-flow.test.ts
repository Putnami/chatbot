import { expect, test } from "@playwright/test";
import { openSidebar, registeredContext } from "../oracle";

test.describe("Oracle: credentials sign-up, sign-in and sign-out", () => {
  test("register signs the new user in", async ({ browser }) => {
    const { context, email, page } = await registeredContext(browser);
    await expect(page.getByTestId("user-email")).toHaveText(email);
    await expect(page).toHaveURL("/");
    await context.close();
  });

  test("sign out returns to a guest session, sign in restores the user", async ({
    browser,
  }) => {
    const { context, email, page, password } = await registeredContext(browser);

    await openSidebar(page);
    await page.getByTestId("user-nav-button").click();
    await page.getByTestId("user-nav-item-auth").click();
    await expect(page.getByTestId("user-email")).toHaveText("Guest", {
      timeout: 15_000,
    });

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByTestId("user-email")).toHaveText(email, {
      timeout: 15_000,
    });
    await context.close();
  });

  // The auth pages render no toaster, so a failed submission shows no message:
  // the visitor stays on the page, still a guest.
  test("sign in with a wrong password keeps the visitor a guest", async ({
    browser,
  }) => {
    const { context, email } = await registeredContext(browser);
    await context.clearCookies();
    const page = await context.newPage();
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForTimeout(2000);
    await expect(page).toHaveURL("/login");
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest");
    await context.close();
  });

  test("register with an existing email does not sign in or change the account", async ({
    browser,
  }) => {
    const { context, email } = await registeredContext(browser);
    await context.clearCookies();
    const page = await context.newPage();
    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("another-password");
    await page.getByRole("button", { name: "Sign up" }).click();
    await page.waitForTimeout(2000);
    await expect(page).toHaveURL("/register");
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest");

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("another-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForTimeout(2000);
    await page.goto("/");
    await expect(page.getByTestId("user-email")).toHaveText("Guest");
    await context.close();
  });

  test("the guest menu offers to log in and leads to /login", async ({
    page,
  }) => {
    await page.goto("/");
    await openSidebar(page);
    await page.getByTestId("user-nav-button").click();
    await expect(page.getByTestId("user-nav-item-auth")).toHaveText(
      "Login to your account"
    );
    await page.getByTestId("user-nav-item-auth").click();
    await expect(page).toHaveURL("/login");
  });
});
