import { describe, expect, it } from "bun:test";
import { ChatbotError } from "../src/lib/errors";

describe("ChatbotError", () => {
  it("answers its status and code", async () => {
    const res = new ChatbotError("forbidden:chat").toResponse();
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "forbidden:chat" });
  });

  it("hides database errors", async () => {
    const res = new ChatbotError("bad_request:database").toResponse();
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      code: "",
      message: "Something went wrong. Please try again later.",
    });
  });
});
