import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  expectChatbotError,
  PNG_BYTES,
  sendChatMessage,
  startGuestSession,
} from "./support";

test.describe("Chat API contract", () => {
  test("POST /api/chat rejects an invalid body", async ({ request }) => {
    await startGuestSession(request);
    const response = await request.post("/api/chat", { data: { nope: 1 } });
    await expectChatbotError(response, 400, "bad_request:api");
  });

  test("POST /api/chat streams a UI message stream", async ({ request }) => {
    await startGuestSession(request);
    const chatId = randomUUID();
    const { response, chunks, done } = await sendChatMessage(request, {
      chatId,
      messageId: randomUUID(),
      text: "Hello there",
    });

    expect(response.headers()["content-type"]).toContain("text/event-stream");
    expect(response.headers()["x-vercel-ai-ui-message-stream"]).toBe("v1");
    expect(done).toBe(true);

    const types = chunks.map((chunk) => chunk.type);
    expect(types[0]).toBe("data-waiting-status");
    expect(types).toContain("data-chat-title");
    const order = ["start", "text-start", "text-delta", "text-end", "finish"];
    const positions = order.map((type) => types.indexOf(type));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(types.at(-1)).toBe("finish");

    const text = chunks
      .filter((chunk) => chunk.type === "text-delta")
      .map((chunk) => chunk.delta)
      .join("");
    expect(text.trim()).toBe("Hello! How can I help you today?");
  });

  test("a streamed chat is saved with its messages", async ({ request }) => {
    await startGuestSession(request);
    const chatId = randomUUID();
    const messageId = randomUUID();
    await sendChatMessage(request, {
      chatId,
      messageId,
      text: "What is the weather?",
    });

    await expect(async () => {
      const response = await request.get(`/api/messages?chatId=${chatId}`);
      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.isReadonly).toBe(false);
      expect(body.visibility).toBe("private");
      expect(typeof body.userId).toBe("string");
      expect(body.messages).toHaveLength(2);
      expect(body.messages[0].id).toBe(messageId);
      expect(body.messages[0].role).toBe("user");
      expect(body.messages[1].role).toBe("assistant");
      const assistantText = body.messages[1].parts
        .filter((part: { type: string }) => part.type === "text")
        .map((part: { text: string }) => part.text)
        .join("");
      expect(assistantText).toContain("sunny");
    }).toPass({ timeout: 10_000 });
  });

  test("another user cannot post to someone else's chat", async ({
    playwright,
    request,
    baseURL,
  }) => {
    await startGuestSession(request);
    const chatId = randomUUID();
    await sendChatMessage(request, {
      chatId,
      messageId: randomUUID(),
      text: "Hello",
    });

    const other = await playwright.request.newContext({ baseURL });
    await startGuestSession(other);
    const response = await other.post("/api/chat", {
      data: {
        id: chatId,
        message: {
          id: randomUUID(),
          parts: [{ text: "Hi", type: "text" }],
          role: "user",
        },
        selectedChatModel: "moonshotai/kimi-k2.5",
        selectedVisibilityType: "private",
      },
    });
    await expectChatbotError(response, 403, "forbidden:chat");

    const messages = await other.get(`/api/messages?chatId=${chatId}`);
    expect(messages.status()).toBe(403);
    expect(await messages.json()).toEqual({ error: "forbidden" });
    await other.dispose();
  });

  test("a public chat is readable, read-only, by another user", async ({
    playwright,
    request,
    baseURL,
  }) => {
    await startGuestSession(request);
    const chatId = randomUUID();
    await sendChatMessage(request, {
      chatId,
      messageId: randomUUID(),
      text: "Hello",
      visibility: "public",
    });

    const other = await playwright.request.newContext({ baseURL });
    await startGuestSession(other);
    await expect(async () => {
      const response = await other.get(`/api/messages?chatId=${chatId}`);
      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.isReadonly).toBe(true);
      expect(body.visibility).toBe("public");
      expect(body.messages.length).toBe(2);
    }).toPass({ timeout: 10_000 });
    await other.dispose();
  });

  test("GET /api/messages contract for missing and unknown chats", async ({
    request,
  }) => {
    await startGuestSession(request);
    const missing = await request.get("/api/messages");
    expect(missing.status()).toBe(400);
    expect(await missing.json()).toEqual({ error: "chatId required" });

    const unknown = await request.get(`/api/messages?chatId=${randomUUID()}`);
    expect(unknown.status()).toBe(200);
    expect(await unknown.json()).toEqual({
      isReadonly: false,
      messages: [],
      userId: null,
      visibility: "private",
    });
  });

  test("DELETE /api/chat deletes the caller's chat", async ({ request }) => {
    await startGuestSession(request);
    const missing = await request.delete("/api/chat");
    await expectChatbotError(missing, 400, "bad_request:api");

    const chatId = randomUUID();
    await sendChatMessage(request, {
      chatId,
      messageId: randomUUID(),
      text: "Hello",
    });

    const response = await request.delete(`/api/chat?id=${chatId}`);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.id).toBe(chatId);

    const again = await request.delete(`/api/chat?id=${chatId}`);
    await expectChatbotError(again, 403, "forbidden:chat");
  });

  test("GET /api/chat/:id/stream answers 204", async ({ request }) => {
    await startGuestSession(request);
    const response = await request.get(`/api/chat/${randomUUID()}/stream`);
    expect(response.status()).toBe(204);
  });
});

test.describe("History API contract", () => {
  test("GET /api/history lists the caller's chats, newest first", async ({
    request,
  }) => {
    await startGuestSession(request);
    const first = randomUUID();
    const second = randomUUID();
    await sendChatMessage(request, {
      chatId: first,
      messageId: randomUUID(),
      text: "Hello",
    });
    await sendChatMessage(request, {
      chatId: second,
      messageId: randomUUID(),
      text: "Hello again",
    });

    const response = await request.get("/api/history?limit=1");
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.hasMore).toBe(true);
    expect(body.chats).toHaveLength(1);
    expect(body.chats[0].id).toBe(second);
    expect(body.chats[0]).toHaveProperty("title");
    expect(body.chats[0]).toHaveProperty("visibility", "private");

    const next = await request.get(
      `/api/history?limit=10&ending_before=${second}`
    );
    const nextBody = await next.json();
    expect(nextBody.hasMore).toBe(false);
    expect(nextBody.chats.map((chat: { id: string }) => chat.id)).toEqual([
      first,
    ]);
  });

  test("GET /api/history rejects both cursors", async ({ request }) => {
    await startGuestSession(request);
    const response = await request.get(
      "/api/history?starting_after=a&ending_before=b"
    );
    await expectChatbotError(response, 400, "bad_request:api");
  });

  test("DELETE /api/history deletes all chats", async ({ request }) => {
    await startGuestSession(request);
    await sendChatMessage(request, {
      chatId: randomUUID(),
      messageId: randomUUID(),
      text: "Hello",
    });
    const response = await request.delete("/api/history");
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.deletedCount).toBe(1);

    const list = await request.get("/api/history");
    expect((await list.json()).chats).toEqual([]);
  });
});

test.describe("Vote API contract", () => {
  test("votes on an assistant message", async ({ request }) => {
    await startGuestSession(request);
    const chatId = randomUUID();
    await sendChatMessage(request, {
      chatId,
      messageId: randomUUID(),
      text: "Hello",
    });

    let assistantId = "";
    await expect(async () => {
      const messages = await (
        await request.get(`/api/messages?chatId=${chatId}`)
      ).json();
      expect(messages.messages).toHaveLength(2);
      assistantId = messages.messages[1].id;
    }).toPass({ timeout: 10_000 });

    const empty = await request.get(`/api/vote?chatId=${chatId}`);
    expect(empty.status()).toBe(200);
    expect(await empty.json()).toEqual([]);

    const vote = await request.patch("/api/vote", {
      data: { chatId, messageId: assistantId, type: "up" },
    });
    expect(vote.status()).toBe(200);
    expect(await vote.text()).toBe("Message voted");

    const votes = await (
      await request.get(`/api/vote?chatId=${chatId}`)
    ).json();
    expect(votes).toEqual([
      { chatId, isUpvoted: true, messageId: assistantId },
    ]);

    await request.patch("/api/vote", {
      data: { chatId, messageId: assistantId, type: "down" },
    });
    const changed = await (
      await request.get(`/api/vote?chatId=${chatId}`)
    ).json();
    expect(changed).toEqual([
      { chatId, isUpvoted: false, messageId: assistantId },
    ]);
  });

  test("vote errors", async ({ request }) => {
    await startGuestSession(request);
    await expectChatbotError(
      await request.get("/api/vote"),
      400,
      "bad_request:api"
    );
    await expectChatbotError(
      await request.get(`/api/vote?chatId=${randomUUID()}`),
      404,
      "not_found:chat"
    );
    await expectChatbotError(
      await request.patch("/api/vote", { data: { chatId: "x" } }),
      400,
      "bad_request:api"
    );
    await expectChatbotError(
      await request.patch("/api/vote", {
        data: { chatId: randomUUID(), messageId: randomUUID(), type: "up" },
      }),
      404,
      "not_found:vote"
    );
  });
});

test.describe("Document and suggestions API contract", () => {
  test("creates, versions, reads and trims a document", async ({ request }) => {
    await startGuestSession(request);
    const id = randomUUID();

    const created = await request.post(`/api/document?id=${id}`, {
      data: { content: "First draft", kind: "text", title: "My doc" },
    });
    expect(created.status()).toBe(200);
    const createdBody = await created.json();
    expect(createdBody).toHaveLength(1);
    expect(createdBody[0]).toMatchObject({
      content: "First draft",
      id,
      kind: "text",
      title: "My doc",
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    const second = await request.post(`/api/document?id=${id}`, {
      data: { content: "Second draft", kind: "text", title: "My doc" },
    });
    expect(second.status()).toBe(200);

    const edited = await request.post(`/api/document?id=${id}`, {
      data: {
        content: "Second draft, edited",
        isManualEdit: true,
        kind: "text",
        title: "My doc",
      },
    });
    expect(edited.status()).toBe(200);

    const read = await request.get(`/api/document?id=${id}`);
    expect(read.status()).toBe(200);
    const versions = await read.json();
    expect(versions.map((doc: { content: string }) => doc.content)).toEqual([
      "First draft",
      "Second draft, edited",
    ]);

    const trimmed = await request.delete(
      `/api/document?id=${id}&timestamp=${encodeURIComponent(versions[0].createdAt)}`
    );
    expect(trimmed.status()).toBe(200);
    const deleted = await trimmed.json();
    expect(deleted).toHaveLength(1);
    expect(deleted[0].content).toBe("Second draft, edited");

    const after = await (await request.get(`/api/document?id=${id}`)).json();
    expect(after).toHaveLength(1);
  });

  test("document errors and ownership", async ({
    playwright,
    request,
    baseURL,
  }) => {
    await startGuestSession(request);
    await expectChatbotError(
      await request.get("/api/document"),
      400,
      "bad_request:api"
    );
    await expectChatbotError(
      await request.get(`/api/document?id=${randomUUID()}`),
      404,
      "not_found:document"
    );
    await expectChatbotError(
      await request.post(`/api/document?id=${randomUUID()}`, {
        data: { content: 1 },
      }),
      400,
      "bad_request:api"
    );
    await expectChatbotError(
      await request.delete(`/api/document?id=${randomUUID()}`),
      400,
      "bad_request:api"
    );

    const id = randomUUID();
    await request.post(`/api/document?id=${id}`, {
      data: { content: "Mine", kind: "code", title: "Code" },
    });
    const other = await playwright.request.newContext({ baseURL });
    await startGuestSession(other);
    await expectChatbotError(
      await other.get(`/api/document?id=${id}`),
      403,
      "forbidden:document"
    );
    await expectChatbotError(
      await other.post(`/api/document?id=${id}`, {
        data: { content: "Theirs", kind: "code", title: "Code" },
      }),
      403,
      "forbidden:document"
    );
    await other.dispose();
  });

  test("GET /api/suggestions", async ({ request }) => {
    await startGuestSession(request);
    await expectChatbotError(
      await request.get("/api/suggestions"),
      400,
      "bad_request:api"
    );
    const response = await request.get(
      `/api/suggestions?documentId=${randomUUID()}`
    );
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);
  });
});

test.describe("Models API contract", () => {
  test("GET /api/models returns the curated capabilities", async ({
    request,
  }) => {
    await startGuestSession(request);
    const response = await request.get("/api/models");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("max-age=86400");
    const body = await response.json();
    expect(body["moonshotai/kimi-k2.5"]).toBeDefined();
    expect(typeof body["moonshotai/kimi-k2.5"].tools).toBe("boolean");
  });
});

test.describe("File upload contract", () => {
  test("uploads a PNG and serves it back", async ({ request, baseURL }) => {
    await startGuestSession(request);
    const response = await request.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: PNG_BYTES,
          mimeType: "image/png",
          name: "pixel one.png",
        },
      },
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.contentType).toBe("image/png");
    expect(body.pathname).toContain("pixel_one");
    expect(typeof body.url).toBe("string");

    const file = await request.get(new URL(body.url, baseURL).toString());
    expect(file.status()).toBe(200);
    expect(file.headers()["content-type"]).toContain("image/png");
    expect(Buffer.compare(await file.body(), PNG_BYTES)).toBe(0);
  });

  test("rejects other file types", async ({ request }) => {
    await startGuestSession(request);
    const response = await request.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: Buffer.from("hello"),
          mimeType: "text/plain",
          name: "notes.txt",
        },
      },
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "File type should be JPEG or PNG",
    });
  });

  test("rejects files over 5 MB", async ({ request }) => {
    await startGuestSession(request);
    const response = await request.post("/api/files/upload", {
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
});
