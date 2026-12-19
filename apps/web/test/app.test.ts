import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createTestApp, type TestApp } from "@putnami/application/testing";
import { ChatbotError } from "../src/lib/errors";
import { app } from "../src/main";

describe("web", () => {
  let testApp: TestApp;

  // Without the Putnami CLI, the first run generates the pages: leave it room.
  beforeAll(async () => {
    testApp = await createTestApp({ app });
  }, 120_000);

  afterAll(async () => {
    await testApp.stop();
  });

  it("answers the health check without a session", async () => {
    const res = await testApp.fetch("/ping");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("pong");
  });

  it("sends a visitor without a session to the guest sign-in", async () => {
    const res = await testApp.fetch("/chat/abc", { redirect: "manual" });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "/api/auth/guest?redirectUrl=%2Fchat%2Fabc"
    );
  });

  it("lets the auth routes through the middleware", async () => {
    const res = await testApp.fetch("/api/auth/session");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: null });
  });
});

describe("ChatbotError", () => {
  it("answers its code, message and status", async () => {
    const res = new ChatbotError("forbidden:chat").toResponse();
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("forbidden:chat");
    expect(typeof body.message).toBe("string");
  });
});
