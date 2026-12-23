import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createTestApp, type TestApp } from "@putnami/application/testing";
import { app } from "../src/main";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp({ app });
});

afterAll(async () => {
  await testApp.stop();
});

describe("middleware", () => {
  test("/ping answers pong", async () => {
    const response = await testApp.fetch("/ping");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("pong");
  });

  test("a page without a session redirects to the guest sign-in", async () => {
    const response = await testApp.fetch("/chat/abc", { redirect: "manual" });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "/api/auth/guest?redirectUrl=%2Fchat%2Fabc"
    );
  });

  test("an API route without a session redirects too", async () => {
    const response = await testApp.fetch("/api/history", {
      redirect: "manual",
    });
    expect(response.status).toBe(307);
  });
});

describe("auth routes", () => {
  test("the session endpoint answers null without a session", async () => {
    const response = await testApp.fetch("/api/auth/session");
    expect(response.status).toBe(200);
    expect(await response.json()).toBeNull();
  });
});
