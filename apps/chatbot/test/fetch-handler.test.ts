import { describe, expect, it } from "bun:test";
import { toHttpResponse } from "../src/lib/http/fetch-handler";

describe("toHttpResponse", () => {
  it("keeps the status, the headers and the streamed body", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("data: a\n\n"));
        controller.enqueue(new TextEncoder().encode("data: b\n\n"));
        controller.close();
      },
    });
    const res = toHttpResponse(
      new Response(body, {
        headers: { "content-type": "text/event-stream", "x-custom": "1" },
        status: 201,
      })
    ).get();
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    expect(res.headers.get("x-custom")).toBe("1");
    expect(await res.text()).toBe("data: a\n\ndata: b\n\n");
  });
});
