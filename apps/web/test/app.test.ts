import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createTestApp } from "@putnami/application/testing";
import { app } from "../src/main";

let testApp: Awaited<ReturnType<typeof createTestApp>>;

beforeAll(async () => {
  testApp = await createTestApp({ app });
});

afterAll(async () => {
  await testApp.stop();
});

describe("session gate", () => {
  test("/ping answers pong without a session", async () => {
    const res = await testApp.fetch("/ping");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("pong");
  });

  test("a page without a session redirects to the guest sign-in", async () => {
    const res = await testApp.fetch("/chat/abc", { redirect: "manual" });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "/api/auth/guest?redirectUrl=%2Fchat%2Fabc"
    );
  });

  test("an API route without a session redirects too", async () => {
    const res = await testApp.fetch("/api/history", { redirect: "manual" });
    expect(res.status).toBe(307);
  });
});

describe("auth routes", () => {
  test("the session endpoint answers an empty session", async () => {
    const res = await testApp.fetch("/api/auth/session");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
  });
});
