import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createTestApp, type TestApp } from "@putnami/application/testing";

// The session gate reads the session cookie: give it a key. No database is
// needed for what these tests reach.
process.env.AUTH_SECRET ??= "test-secret";

const { app } = await import("../src/main");

describe("chatbot", () => {
  let testApp: TestApp;

  // Without the Putnami CLI, the first run generates the pages: leave it room.
  beforeAll(async () => {
    testApp = await createTestApp({ app });
  }, 120_000);

  afterAll(async () => {
    await testApp.stop();
  });

  it("answers /ping without a session", async () => {
    const res = await testApp.fetch("/ping");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("pong");
  });

  it("sends a page request without a session to the guest sign-in", async () => {
    const res = await testApp.fetch("/chat/abc", { redirect: "manual" });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "/api/auth/guest?redirectUrl=%2Fchat%2Fabc"
    );
  });

  it("sends an API request without a session to the guest sign-in", async () => {
    const res = await testApp.fetch("/api/history", { redirect: "manual" });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "/api/auth/guest?redirectUrl=%2Fapi%2Fhistory"
    );
  });

  it("answers the session of a visitor without one", async () => {
    const res = await testApp.fetch("/api/auth/session");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
  });
});
