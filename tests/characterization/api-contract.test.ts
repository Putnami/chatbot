import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { chatBody, expectJsonError, guestClient, sendChat } from "./helpers";

test.describe("POST /api/chat", () => {
  test("rejects a malformed body with bad_request:api", async () => {
    const client = await guestClient();
    const response = await client.post("/api/chat", {
      data: { hello: "world" },
    });
    await expectJsonError(response, 400, "bad_request:api");
  });

  test("rejects a message to another user's chat with forbidden:chat", async () => {
    const owner = await guestClient();
    const { body } = await sendChat(owner, "Hello");
    const intruder = await guestClient();
    const response = await intruder.post("/api/chat", {
      data: chatBody("Hello", { id: body.id }),
    });
    await expectJsonError(response, 403, "forbidden:chat");
  });
});

test.describe("DELETE /api/chat", () => {
  test("needs an id", async () => {
    const client = await guestClient();
    await expectJsonError(
      await client.delete("/api/chat"),
      400,
      "bad_request:api"
    );
  });

  test("refuses another user's chat, deletes the owner's", async () => {
    const owner = await guestClient();
    const { body } = await sendChat(owner, "Hello");
    const intruder = await guestClient();
    await expectJsonError(
      await intruder.delete(`/api/chat?id=${body.id}`),
      403,
      "forbidden:chat"
    );

    const response = await owner.delete(`/api/chat?id=${body.id}`);
    expect(response.status()).toBe(200);
    const deleted = await response.json();
    expect(deleted.id).toBe(body.id);

    const messages = await owner.get(`/api/messages?chatId=${body.id}`);
    expect((await messages.json()).messages).toEqual([]);
  });
});

test.describe("GET /api/messages", () => {
  test("needs a chatId", async () => {
    const client = await guestClient();
    const response = await client.get("/api/messages");
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "chatId required" });
  });

  test("an unknown chat is empty and writable", async () => {
    const client = await guestClient();
    const response = await client.get(`/api/messages?chatId=${randomUUID()}`);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      isReadonly: false,
      messages: [],
      userId: null,
      visibility: "private",
    });
  });

  test("returns the owner's messages and hides a private chat", async () => {
    const owner = await guestClient();
    const { body } = await sendChat(owner, "Hello");
    const response = await owner.get(`/api/messages?chatId=${body.id}`);
    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.isReadonly).toBe(false);
    expect(json.visibility).toBe("private");
    expect(typeof json.userId).toBe("string");
    expect(json.messages.map((m: { role: string }) => m.role)).toEqual([
      "user",
      "assistant",
    ]);
    expect(json.messages[0].parts[0]).toEqual({ text: "Hello", type: "text" });

    const intruder = await guestClient();
    const forbidden = await intruder.get(`/api/messages?chatId=${body.id}`);
    expect(forbidden.status()).toBe(403);
    expect(await forbidden.json()).toEqual({ error: "forbidden" });
  });

  test("a public chat is readable by others, read-only", async () => {
    const owner = await guestClient();
    const { body } = await sendChat(owner, "Hello", {
      selectedVisibilityType: "public",
    });
    const reader = await guestClient();
    const response = await reader.get(`/api/messages?chatId=${body.id}`);
    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.isReadonly).toBe(true);
    expect(json.visibility).toBe("public");
    expect(json.messages).toHaveLength(2);
  });
});

test.describe("/api/history", () => {
  test("lists the user's chats, newest first, with pagination", async () => {
    const client = await guestClient();
    const first = await sendChat(client, "Hello");
    const second = await sendChat(client, "Hello again");

    const response = await client.get("/api/history?limit=10");
    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.hasMore).toBe(false);
    expect(json.chats.map((c: { id: string }) => c.id)).toEqual([
      second.body.id,
      first.body.id,
    ]);
    const [chat] = json.chats;
    expect(Object.keys(chat).sort()).toEqual(
      ["createdAt", "id", "title", "userId", "visibility"].sort()
    );

    const page = await client.get("/api/history?limit=1");
    const pageJson = await page.json();
    expect(pageJson.chats).toHaveLength(1);
    expect(pageJson.hasMore).toBe(true);

    const next = await client.get(
      `/api/history?limit=1&ending_before=${second.body.id}`
    );
    expect((await next.json()).chats[0].id).toBe(first.body.id);
  });

  test("refuses starting_after with ending_before", async () => {
    const client = await guestClient();
    await expectJsonError(
      await client.get("/api/history?starting_after=a&ending_before=b"),
      400,
      "bad_request:api"
    );
  });

  test("a new user has no chats; DELETE clears them all", async () => {
    const client = await guestClient();
    const empty = await client.get("/api/history");
    expect(await empty.json()).toEqual({ chats: [], hasMore: false });

    await sendChat(client, "Hello");
    const deleted = await client.delete("/api/history");
    expect(deleted.status()).toBe(200);
    expect((await deleted.json()).deletedCount).toBe(1);
    const after = await client.get("/api/history");
    expect((await after.json()).chats).toEqual([]);
  });
});

test.describe("/api/vote", () => {
  test("votes up and down on an assistant message", async () => {
    const client = await guestClient();
    const { body } = await sendChat(client, "Hello");
    const chatId = body.id as string;
    const messages = await (
      await client.get(`/api/messages?chatId=${chatId}`)
    ).json();
    const assistant = messages.messages.find(
      (m: { role: string }) => m.role === "assistant"
    );

    const empty = await client.get(`/api/vote?chatId=${chatId}`);
    expect(empty.status()).toBe(200);
    expect(await empty.json()).toEqual([]);

    const up = await client.patch("/api/vote", {
      data: { chatId, messageId: assistant.id, type: "up" },
    });
    expect(up.status()).toBe(200);
    expect(await up.text()).toBe("Message voted");
    expect(
      await (await client.get(`/api/vote?chatId=${chatId}`)).json()
    ).toEqual([{ chatId, isUpvoted: true, messageId: assistant.id }]);

    await client.patch("/api/vote", {
      data: { chatId, messageId: assistant.id, type: "down" },
    });
    expect(
      await (await client.get(`/api/vote?chatId=${chatId}`)).json()
    ).toEqual([{ chatId, isUpvoted: false, messageId: assistant.id }]);
  });

  test("validates parameters and ownership", async () => {
    const client = await guestClient();
    await expectJsonError(
      await client.get("/api/vote"),
      400,
      "bad_request:api"
    );
    await expectJsonError(
      await client.patch("/api/vote", { data: { chatId: "x" } }),
      400,
      "bad_request:api"
    );
    await expectJsonError(
      await client.get(`/api/vote?chatId=${randomUUID()}`),
      404,
      "not_found:chat"
    );
    await expectJsonError(
      await client.patch("/api/vote", {
        data: { chatId: randomUUID(), messageId: randomUUID(), type: "up" },
      }),
      404,
      "not_found:vote"
    );

    const { body } = await sendChat(client, "Hello");
    const intruder = await guestClient();
    await expectJsonError(
      await intruder.get(`/api/vote?chatId=${body.id}`),
      403,
      "forbidden:vote"
    );
    await expectJsonError(
      await client.patch("/api/vote", {
        data: { chatId: body.id, messageId: randomUUID(), type: "up" },
      }),
      404,
      "not_found:vote"
    );
  });
});

test.describe("/api/document", () => {
  test("creates versions, reads them, deletes after a timestamp", async () => {
    const client = await guestClient();
    const id = randomUUID();

    const created = await client.post(`/api/document?id=${id}`, {
      data: { content: "v1", kind: "text", title: "Doc" },
    });
    expect(created.status()).toBe(200);
    const [v1] = await created.json();
    expect(v1).toMatchObject({ content: "v1", id, kind: "text", title: "Doc" });

    await new Promise((resolve) => setTimeout(resolve, 20));
    const second = await client.post(`/api/document?id=${id}`, {
      data: { content: "v2", kind: "text", title: "Doc" },
    });
    expect(second.status()).toBe(200);

    const read = await client.get(`/api/document?id=${id}`);
    expect(read.status()).toBe(200);
    const versions = await read.json();
    expect(versions.map((d: { content: string }) => d.content)).toEqual([
      "v1",
      "v2",
    ]);

    const manual = await client.post(`/api/document?id=${id}`, {
      data: {
        content: "v2-edited",
        isManualEdit: true,
        kind: "text",
        title: "Doc",
      },
    });
    expect(manual.status()).toBe(200);
    const afterEdit = await (await client.get(`/api/document?id=${id}`)).json();
    expect(afterEdit.map((d: { content: string }) => d.content)).toEqual([
      "v1",
      "v2-edited",
    ]);

    const deleted = await client.delete(
      `/api/document?id=${id}&timestamp=${encodeURIComponent(v1.createdAt)}`
    );
    expect(deleted.status()).toBe(200);
    expect(await deleted.json()).toHaveLength(1);
    const remaining = await (await client.get(`/api/document?id=${id}`)).json();
    expect(remaining.map((d: { content: string }) => d.content)).toEqual([
      "v1",
    ]);
  });

  test("validates parameters, body and ownership", async () => {
    const client = await guestClient();
    await expectJsonError(
      await client.get("/api/document"),
      400,
      "bad_request:api"
    );
    await expectJsonError(
      await client.get(`/api/document?id=${randomUUID()}`),
      404,
      "not_found:document"
    );
    await expectJsonError(
      await client.post("/api/document"),
      400,
      "bad_request:api"
    );
    await expectJsonError(
      await client.post(`/api/document?id=${randomUUID()}`, {
        data: { content: "x", kind: "video", title: "t" },
      }),
      400,
      "bad_request:api"
    );
    await expectJsonError(
      await client.delete(`/api/document?id=${randomUUID()}`),
      400,
      "bad_request:api"
    );

    const id = randomUUID();
    await client.post(`/api/document?id=${id}`, {
      data: { content: "mine", kind: "code", title: "Mine" },
    });
    const intruder = await guestClient();
    await expectJsonError(
      await intruder.get(`/api/document?id=${id}`),
      403,
      "forbidden:document"
    );
    await expectJsonError(
      await intruder.post(`/api/document?id=${id}`, {
        data: { content: "theirs", kind: "code", title: "Theirs" },
      }),
      403,
      "forbidden:document"
    );
    await expectJsonError(
      await intruder.delete(
        `/api/document?id=${id}&timestamp=${encodeURIComponent(new Date().toISOString())}`
      ),
      403,
      "forbidden:document"
    );
  });
});

test.describe("/api/suggestions", () => {
  test("needs a documentId, returns [] for a document without any", async () => {
    const client = await guestClient();
    await expectJsonError(
      await client.get("/api/suggestions"),
      400,
      "bad_request:api"
    );
    const response = await client.get(
      `/api/suggestions?documentId=${randomUUID()}`
    );
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);
  });
});

test.describe("/api/models", () => {
  test("returns the curated capabilities, cacheable", async () => {
    const client = await guestClient();
    const response = await client.get("/api/models");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("max-age=86400");
    const json = await response.json();
    expect(json["moonshotai/kimi-k2.5"]).toMatchObject({
      tools: expect.any(Boolean),
    });
  });
});

test.describe("GET /api/chat/:id/stream", () => {
  test("answers 204 (no resumable stream)", async () => {
    const client = await guestClient();
    const response = await client.get(`/api/chat/${randomUUID()}/stream`);
    expect(response.status()).toBe(204);
  });
});

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

test.describe("POST /api/files/upload", () => {
  test("refuses a file that is not JPEG or PNG", async () => {
    const client = await guestClient();
    const response = await client.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: Buffer.from("hello"),
          mimeType: "text/plain",
          name: "a.txt",
        },
      },
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "File type should be JPEG or PNG",
    });
  });

  test("refuses a file over 5 MB", async () => {
    const client = await guestClient();
    const response = await client.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
          mimeType: "image/png",
          name: "big.png",
        },
      },
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "File size should be less than 5MB",
    });
  });

  test("refuses a form without a file", async () => {
    const client = await guestClient();
    const response = await client.post("/api/files/upload", {
      multipart: { other: "value" },
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "No file uploaded" });
  });

  test("stores a PNG and serves it back, or reports the storage failure", async () => {
    // The Next.js app stores on Vercel Blob, which has no credentials here and
    // answers 500 "Upload failed". A working storage backend answers 200 with
    // the blob's url, pathname and content type, and the url serves the bytes.
    const client = await guestClient();
    const response = await client.post("/api/files/upload", {
      multipart: {
        file: { buffer: PNG_1X1, mimeType: "image/png", name: "pixel one.png" },
      },
    });
    if (response.status() === 500) {
      expect(await response.json()).toEqual({ error: "Upload failed" });
      return;
    }
    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.contentType).toBe("image/png");
    expect(json.pathname).toContain("pixel_one");
    const file = await client.get(json.url);
    expect(file.status()).toBe(200);
    expect(Buffer.from(await file.body())).toEqual(PNG_1X1);
  });
});
