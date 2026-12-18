import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createTestApp, type TestApp } from "@putnami/application/testing";

describe("chatbot", () => {
  let testApp: TestApp;

  // Without the Putnami CLI, the first run generates the pages: leave it room.
  beforeAll(async () => {
    // Sessions encrypt their cookie with session.cookieSecret.
    process.env.CONFIG_DATA = `session:\n  cookieSecret: "${"t".repeat(32)}"\n`;
    const { app } = await import("../src/main");
    testApp = await createTestApp({ app });
  }, 120_000);

  afterAll(async () => {
    await testApp.stop();
  });

  it("answers the health check", async () => {
    const res = await testApp.fetch("/ping");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("pong");
  });

  it("sends a visitor without a session to the guest sign-in", async () => {
    const res = await testApp.fetch("/chat/abc", { redirect: "manual" });
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    expect(res.headers.get("location")).toContain(
      "/api/auth/guest?redirectUrl=%2Fchat%2Fabc"
    );
  });
});
