import { expect, test } from "@playwright/test";
import { anonymous, expectRedirect, newGuest } from "../support/http";

// Characterization of the middleware and the guest session: what a client
// without a session sees, and what a guest sees.

test.describe("Middleware and guest session", () => {
  test("GET /ping answers pong without a session", async () => {
    const ctx = await anonymous();
    const res = await ctx.get("/ping", { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(await res.text()).toBe("pong");
  });

  for (const path of [
    "/",
    "/chat/abc",
    "/login",
    "/register",
    "/api/history",
  ]) {
    test(`GET ${path} without a session redirects to the guest sign-in`, async () => {
      const ctx = await anonymous();
      const res = await ctx.get(path, { maxRedirects: 0 });
      expectRedirect(
        res,
        `/api/auth/guest?redirectUrl=${encodeURIComponent(path)}`
      );
    });
  }

  test("the guest sign-in sets a session and redirects to redirectUrl", async () => {
    const ctx = await anonymous();
    const res = await ctx.get("/api/auth/guest?redirectUrl=%2Fchat%2Fxyz", {
      maxRedirects: 0,
    });
    expectRedirect(res, "/chat/xyz");
    const cookies = res
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie");
    expect(cookies.length).toBeGreaterThan(0);
    expect(cookies.some((c) => /httponly/i.test(c.value))).toBe(true);
  });

  test("the guest sign-in defaults to / and refuses an off-site redirectUrl", async () => {
    const queries = [
      "",
      "?redirectUrl=%2F%2Fevil.example",
      "?redirectUrl=https%3A%2F%2Fevil.example",
    ];
    await Promise.all(
      queries.map(async (query) => {
        const ctx = await anonymous();
        const res = await ctx.get(`/api/auth/guest${query}`, {
          maxRedirects: 0,
        });
        expectRedirect(res, "/");
      })
    );
  });

  test("a guest who already has a session is redirected to / by the guest sign-in", async () => {
    const ctx = await newGuest();
    const res = await ctx.get("/api/auth/guest?redirectUrl=%2Fchat%2Fxyz", {
      maxRedirects: 0,
    });
    expectRedirect(res, "/");
  });

  test("a guest reaches pages and APIs without redirect", async () => {
    const ctx = await newGuest();
    await Promise.all(
      ["/", "/login", "/register", "/chat/abc"].map(async (path) => {
        const res = await ctx.get(path, { maxRedirects: 0 });
        expect(res.status(), path).toBe(200);
        expect(res.headers()["content-type"]).toContain("text/html");
      })
    );
    const api = await ctx.get("/api/history", { maxRedirects: 0 });
    expect(api.status()).toBe(200);
  });

  test("the session survives across requests (same user)", async () => {
    const ctx = await newGuest();
    const a = await ctx.get("/api/history");
    const b = await ctx.get("/api/history");
    expect(a.status()).toBe(200);
    expect(b.status()).toBe(200);
    expect(await a.json()).toEqual(await b.json());
  });

  test("a forged session cookie is treated as no session", async () => {
    const ctx = await anonymous();
    const res = await ctx.get("/api/history", {
      headers: {
        cookie:
          "authjs.session-token=forged; __Secure-authjs.session-token=forged; session=forged; putnami_session=forged",
      },
      maxRedirects: 0,
    });
    expectRedirect(res, /\/api\/auth\/guest\?redirectUrl=%2Fapi%2Fhistory$/);
  });
});
