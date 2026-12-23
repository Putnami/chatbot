import { expect, test } from "@playwright/test";
import {
  newGuest,
  PNG_BYTES,
  parseUIMessageStream,
  sendChatMessage,
  uuid,
} from "../contract";

// Characterization of the HTTP contract of the API routes, for a signed-in
// (guest) user. Requests without a session never reach the routes: the
// middleware redirects them (see contract-session.test.ts).

test.describe("POST /api/chat: the chat stream protocol", () => {
  test("rejects an invalid body with 400 bad_request:api", async () => {
    const context = await newGuest();
    const response = await context.post("/api/chat", { data: { id: "x" } });
    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.code).toBe("bad_request:api");
    expect(typeof body.message).toBe("string");
  });

  test("streams a UI message stream and stores the chat", async () => {
    const context = await newGuest();
    const chatId = uuid();
    const { body, message, response } = await sendChatMessage(
      context,
      chatId,
      "Hello there"
    );

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/event-stream");
    expect(response.headers()["x-vercel-ai-ui-message-stream"]).toBe("v1");

    const { events, done } = parseUIMessageStream(body);
    expect(done).toBe(true);
    // Transient data parts (such as data-waiting-status) may come first.
    const types = events.map((e) => e.type);
    expect(types.find((t) => !t.startsWith("data-"))).toBe("start");
    expect(types).toContain("text-start");
    expect(types).toContain("text-delta");
    expect(types).toContain("text-end");
    expect(types.at(-1)).toBe("finish");

    const text = events
      .filter((e) => e.type === "text-delta")
      .map((e) => e.delta)
      .join("");
    expect(text).toContain("Hello! How can I help you today?");

    const title = events.find((e) => e.type === "data-chat-title");
    expect(title?.data).toBe("Test Conversation");

    // The chat and both messages are stored.
    await expect
      .poll(async () => {
        const res = await context.get(`/api/messages?chatId=${chatId}`);
        return (await res.json()).messages?.length;
      })
      .toBe(2);
    const stored = await (
      await context.get(`/api/messages?chatId=${chatId}`)
    ).json();
    expect(stored.isReadonly).toBe(false);
    expect(stored.visibility).toBe("private");
    expect(typeof stored.userId).toBe("string");
    expect(stored.messages[0].id).toBe(message.id);
    expect(stored.messages[0].role).toBe("user");
    expect(stored.messages[1].role).toBe("assistant");

    // It is listed in the history, with its generated title.
    await expect
      .poll(async () => {
        const res = await context.get("/api/history?limit=10");
        const history = await res.json();
        return history.chats.find((c: { id: string }) => c.id === chatId)
          ?.title;
      })
      .toBe("Test Conversation");
  });

  test("another user cannot post to a chat they do not own", async () => {
    const owner = await newGuest();
    const chatId = uuid();
    await sendChatMessage(owner, chatId, "Hello");

    const intruder = await newGuest();
    const { response } = await sendChatMessage(intruder, chatId, "Hi");
    expect(response.status()).toBe(403);
    expect((await response.json()).code).toBe("forbidden:chat");
  });
});

test.describe("DELETE /api/chat", () => {
  test("requires an id", async () => {
    const context = await newGuest();
    const response = await context.delete("/api/chat");
    expect(response.status()).toBe(400);
    expect((await response.json()).code).toBe("bad_request:api");
  });

  test("refuses another user's chat, deletes one's own", async () => {
    const owner = await newGuest();
    const chatId = uuid();
    await sendChatMessage(owner, chatId, "Hello");

    const intruder = await newGuest();
    const refused = await intruder.delete(`/api/chat?id=${chatId}`);
    expect(refused.status()).toBe(403);
    expect((await refused.json()).code).toBe("forbidden:chat");

    const deleted = await owner.delete(`/api/chat?id=${chatId}`);
    expect(deleted.status()).toBe(200);
    expect((await deleted.json()).id).toBe(chatId);

    const after = await (
      await owner.get(`/api/messages?chatId=${chatId}`)
    ).json();
    expect(after.messages).toEqual([]);
    expect(after.userId).toBeNull();
  });
});

test.describe("GET /api/chat/:id/stream", () => {
  test("answers 204 with no body", async () => {
    const context = await newGuest();
    const response = await context.get(`/api/chat/${uuid()}/stream`);
    expect(response.status()).toBe(204);
    expect(await response.text()).toBe("");
  });
});

test.describe("/api/history", () => {
  test("lists an empty history for a new user", async () => {
    const context = await newGuest();
    const response = await context.get("/api/history");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ chats: [], hasMore: false });
  });

  test("refuses starting_after together with ending_before", async () => {
    const context = await newGuest();
    const response = await context.get(
      "/api/history?starting_after=a&ending_before=b"
    );
    expect(response.status()).toBe(400);
    expect((await response.json()).code).toBe("bad_request:api");
  });

  test("paginates with limit and hasMore", async () => {
    const context = await newGuest();
    await sendChatMessage(context, uuid(), "Hello one");
    await sendChatMessage(context, uuid(), "Hello two");
    const response = await context.get("/api/history?limit=1");
    const body = await response.json();
    expect(body.chats).toHaveLength(1);
    expect(body.hasMore).toBe(true);
    const next = await (
      await context.get(
        `/api/history?limit=1&ending_before=${body.chats[0].id}`
      )
    ).json();
    expect(next.chats).toHaveLength(1);
    expect(next.chats[0].id).not.toBe(body.chats[0].id);
  });

  test("DELETE removes all the user's chats", async () => {
    const context = await newGuest();
    await sendChatMessage(context, uuid(), "Hello");
    const response = await context.delete("/api/history");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ deletedCount: 1 });
    expect(await (await context.get("/api/history")).json()).toEqual({
      chats: [],
      hasMore: false,
    });
  });
});

test.describe("GET /api/messages", () => {
  test("requires chatId", async () => {
    const context = await newGuest();
    const response = await context.get("/api/messages");
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "chatId required" });
  });

  test("answers an empty private chat for an unknown id", async () => {
    const context = await newGuest();
    const response = await context.get(`/api/messages?chatId=${uuid()}`);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      isReadonly: false,
      messages: [],
      userId: null,
      visibility: "private",
    });
  });

  test("refuses another user's private chat with 403", async () => {
    const owner = await newGuest();
    const chatId = uuid();
    await sendChatMessage(owner, chatId, "Hello");
    const intruder = await newGuest();
    const response = await intruder.get(`/api/messages?chatId=${chatId}`);
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ error: "forbidden" });
  });
});

test.describe("GET /api/models", () => {
  test("answers the model capabilities, cacheable", async () => {
    const context = await newGuest();
    const response = await context.get("/api/models");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("max-age=86400");
    const body = await response.json();
    expect(body["moonshotai/kimi-k2.5"]).toBeTruthy();
    expect(typeof body["moonshotai/kimi-k2.5"].tools).toBe("boolean");
  });
});

test.describe("/api/vote", () => {
  test("GET requires chatId", async () => {
    const context = await newGuest();
    const response = await context.get("/api/vote");
    expect(response.status()).toBe(400);
    expect((await response.json()).code).toBe("bad_request:api");
  });

  test("GET of an unknown chat is 404 not_found:chat", async () => {
    const context = await newGuest();
    const response = await context.get(`/api/vote?chatId=${uuid()}`);
    expect(response.status()).toBe(404);
    expect((await response.json()).code).toBe("not_found:chat");
  });

  test("PATCH validates its body", async () => {
    const context = await newGuest();
    const response = await context.patch("/api/vote", { data: {} });
    expect(response.status()).toBe(400);
    expect((await response.json()).code).toBe("bad_request:api");
  });

  test("PATCH on an unknown chat is 404 not_found:vote", async () => {
    const context = await newGuest();
    const response = await context.patch("/api/vote", {
      data: { chatId: uuid(), messageId: uuid(), type: "up" },
    });
    expect(response.status()).toBe(404);
    expect((await response.json()).code).toBe("not_found:vote");
  });

  test("votes on a message, lists the votes, refuses other users", async () => {
    const owner = await newGuest();
    const chatId = uuid();
    await sendChatMessage(owner, chatId, "Hello");
    let messages: { id: string; role: string }[] = [];
    await expect
      .poll(async () => {
        ({ messages } = await (
          await owner.get(`/api/messages?chatId=${chatId}`)
        ).json());
        return messages.length;
      })
      .toBe(2);
    const assistant = messages.find((m) => m.role === "assistant");
    if (!assistant) {
      throw new Error("no assistant message");
    }

    const voted = await owner.patch("/api/vote", {
      data: { chatId, messageId: assistant.id, type: "up" },
    });
    expect(voted.status()).toBe(200);
    expect(await voted.text()).toBe("Message voted");

    const votes = await (await owner.get(`/api/vote?chatId=${chatId}`)).json();
    expect(votes).toEqual([
      { chatId, isUpvoted: true, messageId: assistant.id },
    ]);

    await owner.patch("/api/vote", {
      data: { chatId, messageId: assistant.id, type: "down" },
    });
    const changed = await (
      await owner.get(`/api/vote?chatId=${chatId}`)
    ).json();
    expect(changed[0].isUpvoted).toBe(false);

    const unknownMessage = await owner.patch("/api/vote", {
      data: { chatId, messageId: uuid(), type: "up" },
    });
    expect(unknownMessage.status()).toBe(404);

    const intruder = await newGuest();
    const refusedGet = await intruder.get(`/api/vote?chatId=${chatId}`);
    expect(refusedGet.status()).toBe(403);
    expect((await refusedGet.json()).code).toBe("forbidden:vote");
    const refusedPatch = await intruder.patch("/api/vote", {
      data: { chatId, messageId: assistant.id, type: "up" },
    });
    expect(refusedPatch.status()).toBe(403);
    expect((await refusedPatch.json()).code).toBe("forbidden:vote");
  });
});

test.describe("/api/document", () => {
  test("GET requires an id", async () => {
    const context = await newGuest();
    const response = await context.get("/api/document");
    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.code).toBe("bad_request:api");
    expect(body.cause).toBe("Parameter id is missing");
  });

  test("GET of an unknown document is 404 not_found:document", async () => {
    const context = await newGuest();
    const response = await context.get(`/api/document?id=${uuid()}`);
    expect(response.status()).toBe(404);
    expect((await response.json()).code).toBe("not_found:document");
  });

  test("POST validates its body", async () => {
    const context = await newGuest();
    const response = await context.post(`/api/document?id=${uuid()}`, {
      data: { title: "x" },
    });
    expect(response.status()).toBe(400);
    expect((await response.json()).cause).toBe("Invalid request body.");
  });

  test("creates versions, edits, reads, deletes, refuses other users", async () => {
    const owner = await newGuest();
    const id = uuid();

    const created = await owner.post(`/api/document?id=${id}`, {
      data: { content: "first", kind: "text", title: "Doc" },
    });
    expect(created.status()).toBe(200);
    const [first] = await created.json();
    expect(first).toMatchObject({ content: "first", id, kind: "text" });

    // A second POST without isManualEdit adds a version.
    await new Promise((resolve) => setTimeout(resolve, 20));
    await owner.post(`/api/document?id=${id}`, {
      data: { content: "second", kind: "text", title: "Doc" },
    });
    let versions = await (await owner.get(`/api/document?id=${id}`)).json();
    expect(versions.map((d: { content: string }) => d.content)).toEqual([
      "first",
      "second",
    ]);

    // A manual edit replaces the content of the latest version.
    const edited = await owner.post(`/api/document?id=${id}`, {
      data: {
        content: "second, edited",
        isManualEdit: true,
        kind: "text",
        title: "Doc",
      },
    });
    expect(edited.status()).toBe(200);
    versions = await (await owner.get(`/api/document?id=${id}`)).json();
    expect(versions.map((d: { content: string }) => d.content)).toEqual([
      "first",
      "second, edited",
    ]);

    const intruder = await newGuest();
    const refusedGet = await intruder.get(`/api/document?id=${id}`);
    expect(refusedGet.status()).toBe(403);
    expect((await refusedGet.json()).code).toBe("forbidden:document");
    const refusedPost = await intruder.post(`/api/document?id=${id}`, {
      data: { content: "hijack", kind: "text", title: "Doc" },
    });
    expect(refusedPost.status()).toBe(403);

    const missingTimestamp = await owner.delete(`/api/document?id=${id}`);
    expect(missingTimestamp.status()).toBe(400);
    expect((await missingTimestamp.json()).cause).toBe(
      "Parameter timestamp is required."
    );

    const refusedDelete = await intruder.delete(
      `/api/document?id=${id}&timestamp=${encodeURIComponent(versions[0].createdAt)}`
    );
    expect(refusedDelete.status()).toBe(403);

    const deleted = await owner.delete(
      `/api/document?id=${id}&timestamp=${encodeURIComponent(versions[0].createdAt)}`
    );
    expect(deleted.status()).toBe(200);
    const removed = await deleted.json();
    expect(removed).toHaveLength(1);
    expect(removed[0].content).toBe("second, edited");
    versions = await (await owner.get(`/api/document?id=${id}`)).json();
    expect(versions).toHaveLength(1);
  });
});

test.describe("GET /api/suggestions", () => {
  test("requires documentId", async () => {
    const context = await newGuest();
    const response = await context.get("/api/suggestions");
    expect(response.status()).toBe(400);
    expect((await response.json()).code).toBe("bad_request:api");
  });

  test("answers an empty list for a document without suggestions", async () => {
    const context = await newGuest();
    const response = await context.get(`/api/suggestions?documentId=${uuid()}`);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);
  });
});

test.describe("POST /api/files/upload", () => {
  test("requires a file", async () => {
    const context = await newGuest();
    const response = await context.post("/api/files/upload", {
      multipart: { other: "x" },
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "No file uploaded" });
  });

  test("refuses a file that is not JPEG or PNG", async () => {
    const context = await newGuest();
    const response = await context.post("/api/files/upload", {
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
    const context = await newGuest();
    const response = await context.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
          mimeType: "image/png",
          name: "big.png",
        },
      },
    });
    expect(response.status()).toBe(400);
    expect((await response.json()).error).toContain(
      "File size should be less than 5MB"
    );
  });

  test("stores a PNG and serves it back, or reports the storage failure", async () => {
    const context = await newGuest();
    const response = await context.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: PNG_BYTES,
          mimeType: "image/png",
          name: "pixel one.png",
        },
      },
    });
    const body = await response.json();
    if (response.status() === 500) {
      // No storage backend is configured (the Next.js app needs a Vercel Blob
      // token): the route reports the failure.
      expect(body).toEqual({ error: "Upload failed" });
      return;
    }
    expect(response.status()).toBe(200);
    expect(body.contentType).toBe("image/png");
    expect(body.pathname).toContain("pixel_one");
    expect(typeof body.url).toBe("string");
    const served = await context.get(body.url);
    expect(served.status()).toBe(200);
    expect(Buffer.from(await served.body()).equals(PNG_BYTES)).toBe(true);
  });
});
