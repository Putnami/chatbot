import { describe, expect, it } from "bun:test";
import { decodeSession, encodeSession } from "../src/lib/auth/session";

process.env.AUTH_SECRET ??= "test-secret-for-unit-tests-0123456789";

describe("session cookie", () => {
  it("round-trips a user", () => {
    const token = encodeSession({ email: "guest-1", id: "u1", type: "guest" });
    expect(decodeSession(token)?.user).toEqual({
      email: "guest-1",
      id: "u1",
      type: "guest",
    });
  });

  it("rejects a forged token", () => {
    const token = encodeSession({ email: "a@b.c", id: "u1", type: "regular" });
    const [data] = token.split(".");
    expect(decodeSession(`${data}.forged`)).toBeNull();
    expect(decodeSession("forged")).toBeNull();
    expect(decodeSession(undefined)).toBeNull();
  });
});
