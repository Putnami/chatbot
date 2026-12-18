// Characterization tests: the HTTP contract of each API route (status, body
// shape, authorization), the chat stream protocol, votes, documents,
// suggestions and file upload. Written against the Next.js app before its
// migration; the migrated app must pass them unchanged.
import { expect, test } from "@playwright/test";
import {
  chatBody,
  createChat,
  db,
  guestContext,
  PNG_BYTES,
  parseUIMessageStream,
  textOf,
  userIdOfChat,
} from "../support/api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function expectError(body: unknown, code: string) {
  expect(body).toMatchObject({ code, message: expect.any(String) });
}

test.describe("POST /api/chat", () => {
  test("streams the UI message stream of a new chat", async () => {
    const ctx = await guestContext();
    const body = chatBody({ text: "Hello" });
    const res = await ctx.post("/api/chat", { data: body });

    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/event-stream");
    expect(res.headers()["x-vercel-ai-ui-message-stream"]).toBe("v1");

    const { chunks, done } = parseUIMessageStream(await res.text());
    expect(done).toBe(true);
    const types = chunks.map((chunk) => chunk.type);
    // The transient waiting status comes first, then the assistant message.
    expect(types[0]).toBe("data-waiting-status");
    expect(chunks[0]).toMatchObject({
      data: { message: "Waiting...", phase: "waiting" },
      transient: true,
    });
    const start = chunks.find((chunk) => chunk.type === "start");
    expect(start?.messageId).toMatch(UUID);
    expect(types.indexOf("start")).toBeLessThan(types.indexOf("text-start"));
    expect(types.at(-1)).toBe("finish");
    expect(types).toContain("text-start");
    expect(types).toContain("text-end");
    expect(textOf(chunks).trim()).toBe("Hello! How can I help you today?");
    expect(chunks.find((chunk) => chunk.type === "data-chat-title")?.data).toBe(
      "Test Conversation"
    );
  });

  test("saves the chat, its messages and its title", async () => {
    const ctx = await guestContext();
    const { chatId, messageId } = await createChat(ctx, {
      text: "What is the weather?",
    });

    const res = await ctx.get(`/api/messages?chatId=${chatId}`);
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.isReadonly).toBe(false);
    expect(data.visibility).toBe("private");
    expect(data.userId).toMatch(UUID);
    expect(data.messages).toHaveLength(2);
    expect(data.messages[0]).toMatchObject({
      id: messageId,
      parts: [{ text: "What is the weather?", type: "text" }],
      role: "user",
    });
    expect(data.messages[1].role).toBe("assistant");
    expect(JSON.stringify(data.messages[1].parts)).toContain(
      "The weather in San Francisco is sunny"
    );

    await expect
      .poll(async () => {
        const history = await (await ctx.get("/api/history")).json();
        return history.chats.find((c: { id: string }) => c.id === chatId)
          ?.title;
      })
      .toBe("Test Conversation");
  });

  test("continues an existing chat with its history", async () => {
    const ctx = await guestContext();
    const { chatId } = await createChat(ctx, { text: "Hello" });
    const res = await ctx.post("/api/chat", {
      data: chatBody({ chatId, text: "And the weather?" }),
    });
    expect(res.status()).toBe(200);
    const { chunks } = parseUIMessageStream(await res.text());
    expect(textOf(chunks)).toContain("The weather in San Francisco");
    expect(chunks.some((c) => c.type === "data-chat-title")).toBe(false);
    const data = await (await ctx.get(`/api/messages?chatId=${chatId}`)).json();
    expect(data.messages).toHaveLength(4);
  });

  test("rejects an invalid body with 400 bad_request:api", async () => {
    const ctx = await guestContext();
    const res = await ctx.post("/api/chat", { data: { id: "not-a-uuid" } });
    expect(res.status()).toBe(400);
    expectError(await res.json(), "bad_request:api");

    const tooLong = chatBody({ text: "x".repeat(2001) });
    const res2 = await ctx.post("/api/chat", { data: tooLong });
    expect(res2.status()).toBe(400);
    expectError(await res2.json(), "bad_request:api");
  });

  test("refuses another user's chat with 403 forbidden:chat", async () => {
    const owner = await guestContext();
    const { chatId } = await createChat(owner);
    const other = await guestContext();
    const res = await other.post("/api/chat", {
      data: chatBody({ chatId }),
    });
    expect(res.status()).toBe(403);
    expectError(await res.json(), "forbidden:chat");
  });

  test("an unknown model falls back to the default model", async () => {
    const ctx = await guestContext();
    const body = { ...chatBody(), selectedChatModel: "unknown/model" };
    const res = await ctx.post("/api/chat", { data: body });
    expect(res.status()).toBe(200);
    const { chunks } = parseUIMessageStream(await res.text());
    expect(textOf(chunks).length).toBeGreaterThan(0);
  });
});

test.describe("DELETE /api/chat", () => {
  test("deletes an own chat and answers it", async () => {
    const ctx = await guestContext();
    const { chatId } = await createChat(ctx);
    const res = await ctx.delete(`/api/chat?id=${chatId}`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ id: chatId });
    const after = await (
      await ctx.get(`/api/messages?chatId=${chatId}`)
    ).json();
    expect(after).toEqual({
      isReadonly: false,
      messages: [],
      userId: null,
      visibility: "private",
    });
  });

  test("answers 400 without an id and 403 for another user's chat", async () => {
    const owner = await guestContext();
    const { chatId } = await createChat(owner);
    const other = await guestContext();

    const missing = await other.delete("/api/chat");
    expect(missing.status()).toBe(400);
    expectError(await missing.json(), "bad_request:api");

    const forbidden = await other.delete(`/api/chat?id=${chatId}`);
    expect(forbidden.status()).toBe(403);
    expectError(await forbidden.json(), "forbidden:chat");
  });
});

test.describe("GET /api/chat/:id/stream", () => {
  test("answers 204 without a body", async () => {
    const ctx = await guestContext();
    const res = await ctx.get(`/api/chat/${crypto.randomUUID()}/stream`);
    expect(res.status()).toBe(204);
    expect(await res.text()).toBe("");
  });
});

test.describe("/api/history", () => {
  test("lists the user's chats, newest first, with hasMore", async () => {
    const ctx = await guestContext();
    const empty = await ctx.get("/api/history");
    expect(empty.status()).toBe(200);
    expect(await empty.json()).toEqual({ chats: [], hasMore: false });

    const first = await createChat(ctx);
    const second = await createChat(ctx);
    const res = await ctx.get("/api/history?limit=1");
    const page = await res.json();
    expect(page.hasMore).toBe(true);
    expect(page.chats).toHaveLength(1);
    expect(page.chats[0]).toMatchObject({
      id: second.chatId,
      userId: expect.stringMatching(UUID),
      visibility: "private",
    });
    expect(Object.keys(page.chats[0]).sort()).toEqual(
      ["createdAt", "id", "title", "userId", "visibility"].sort()
    );

    const next = await (
      await ctx.get(`/api/history?limit=1&ending_before=${second.chatId}`)
    ).json();
    expect(next.chats.map((c: { id: string }) => c.id)).toEqual([first.chatId]);
    expect(next.hasMore).toBe(false);
  });

  test("refuses both cursors with 400 bad_request:api", async () => {
    const ctx = await guestContext();
    const res = await ctx.get(
      `/api/history?starting_after=${crypto.randomUUID()}&ending_before=${crypto.randomUUID()}`
    );
    expect(res.status()).toBe(400);
    expectError(await res.json(), "bad_request:api");
  });

  test("deletes every chat of the user", async () => {
    const ctx = await guestContext();
    await createChat(ctx);
    await createChat(ctx);
    const res = await ctx.delete("/api/history");
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ deletedCount: 2 });
    expect(await (await ctx.get("/api/history")).json()).toEqual({
      chats: [],
      hasMore: false,
    });
  });
});

test.describe("GET /api/messages", () => {
  test("answers 400 without chatId", async () => {
    const ctx = await guestContext();
    const res = await ctx.get("/api/messages");
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: "chatId required" });
  });

  test("answers an empty chat for an unknown id", async () => {
    const ctx = await guestContext();
    const res = await ctx.get(`/api/messages?chatId=${crypto.randomUUID()}`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({
      isReadonly: false,
      messages: [],
      userId: null,
      visibility: "private",
    });
  });

  test("a private chat is forbidden to others, a public one is read-only", async () => {
    const owner = await guestContext();
    const priv = await createChat(owner);
    const pub = await createChat(owner, { visibility: "public" });
    const other = await guestContext();

    const forbidden = await other.get(`/api/messages?chatId=${priv.chatId}`);
    expect(forbidden.status()).toBe(403);
    expect(await forbidden.json()).toEqual({ error: "forbidden" });

    const readonly = await other.get(`/api/messages?chatId=${pub.chatId}`);
    expect(readonly.status()).toBe(200);
    const data = await readonly.json();
    expect(data.isReadonly).toBe(true);
    expect(data.visibility).toBe("public");
    expect(data.messages).toHaveLength(2);
  });
});

test.describe("GET /api/models", () => {
  test("answers the model capabilities, cacheable for a day", async () => {
    const ctx = await guestContext();
    const res = await ctx.get("/api/models");
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("max-age=86400");
    const capabilities = await res.json();
    expect(capabilities["moonshotai/kimi-k2.5"]).toMatchObject({
      reasoning: expect.any(Boolean),
      tools: expect.any(Boolean),
    });
  });
});

test.describe("/api/vote", () => {
  test("votes up then down an assistant message", async () => {
    const ctx = await guestContext();
    const { chatId } = await createChat(ctx);
    const { messages } = await (
      await ctx.get(`/api/messages?chatId=${chatId}`)
    ).json();
    const assistantId = messages[1].id;

    const empty = await ctx.get(`/api/vote?chatId=${chatId}`);
    expect(empty.status()).toBe(200);
    expect(await empty.json()).toEqual([]);

    const up = await ctx.patch("/api/vote", {
      data: { chatId, messageId: assistantId, type: "up" },
    });
    expect(up.status()).toBe(200);
    expect(await up.text()).toBe("Message voted");
    expect(await (await ctx.get(`/api/vote?chatId=${chatId}`)).json()).toEqual([
      { chatId, isUpvoted: true, messageId: assistantId },
    ]);

    await ctx.patch("/api/vote", {
      data: { chatId, messageId: assistantId, type: "down" },
    });
    expect(await (await ctx.get(`/api/vote?chatId=${chatId}`)).json()).toEqual([
      { chatId, isUpvoted: false, messageId: assistantId },
    ]);
  });

  test("answers 400, 404 and 403 as the route documents", async () => {
    const owner = await guestContext();
    const { chatId, messageId } = await createChat(owner);
    const other = await guestContext();

    const noChatId = await owner.get("/api/vote");
    expect(noChatId.status()).toBe(400);
    expectError(await noChatId.json(), "bad_request:api");

    const unknownChat = await owner.get(
      `/api/vote?chatId=${crypto.randomUUID()}`
    );
    expect(unknownChat.status()).toBe(404);
    expectError(await unknownChat.json(), "not_found:chat");

    const othersVotes = await other.get(`/api/vote?chatId=${chatId}`);
    expect(othersVotes.status()).toBe(403);
    expectError(await othersVotes.json(), "forbidden:vote");

    const badBody = await owner.patch("/api/vote", { data: { chatId } });
    expect(badBody.status()).toBe(400);
    expectError(await badBody.json(), "bad_request:api");

    const unknownChatVote = await owner.patch("/api/vote", {
      data: { chatId: crypto.randomUUID(), messageId, type: "up" },
    });
    expect(unknownChatVote.status()).toBe(404);
    expectError(await unknownChatVote.json(), "not_found:vote");

    const unknownMessage = await owner.patch("/api/vote", {
      data: { chatId, messageId: crypto.randomUUID(), type: "up" },
    });
    expect(unknownMessage.status()).toBe(404);
    expectError(await unknownMessage.json(), "not_found:vote");

    const othersVote = await other.patch("/api/vote", {
      data: { chatId, messageId, type: "up" },
    });
    expect(othersVote.status()).toBe(403);
    expectError(await othersVote.json(), "forbidden:vote");
  });
});

test.describe("/api/document", () => {
  test("creates versions, lists them and deletes the later ones", async () => {
    const ctx = await guestContext();
    const id = crypto.randomUUID();

    const created = await ctx.post(`/api/document?id=${id}`, {
      data: { content: "First", kind: "text", title: "Doc" },
    });
    expect(created.status()).toBe(200);
    const [first] = await created.json();
    expect(first).toMatchObject({
      content: "First",
      id,
      kind: "text",
      title: "Doc",
      userId: expect.stringMatching(UUID),
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    const second = await ctx.post(`/api/document?id=${id}`, {
      data: { content: "Second", kind: "text", title: "Doc" },
    });
    expect(second.status()).toBe(200);

    const list = await ctx.get(`/api/document?id=${id}`);
    expect(list.status()).toBe(200);
    const versions = await list.json();
    expect(versions.map((d: { content: string }) => d.content)).toEqual([
      "First",
      "Second",
    ]);

    // A manual edit updates the latest version in place.
    const edited = await ctx.post(`/api/document?id=${id}`, {
      data: {
        content: "Second, edited",
        isManualEdit: true,
        kind: "text",
        title: "Doc",
      },
    });
    expect(edited.status()).toBe(200);
    const afterEdit = await (await ctx.get(`/api/document?id=${id}`)).json();
    expect(afterEdit.map((d: { content: string }) => d.content)).toEqual([
      "First",
      "Second, edited",
    ]);

    const deleted = await ctx.delete(
      `/api/document?id=${id}&timestamp=${encodeURIComponent(
        new Date(new Date(first.createdAt).getTime() + 1).toISOString()
      )}`
    );
    expect(deleted.status()).toBe(200);
    const removed = await deleted.json();
    expect(removed).toHaveLength(1);
    expect(removed[0].content).toBe("Second, edited");
    const remaining = await (await ctx.get(`/api/document?id=${id}`)).json();
    expect(remaining.map((d: { content: string }) => d.content)).toEqual([
      "First",
    ]);
  });

  test("answers 400, 404 and 403 as the route documents", async () => {
    const owner = await guestContext();
    const other = await guestContext();
    const id = crypto.randomUUID();
    await owner.post(`/api/document?id=${id}`, {
      data: { content: "Mine", kind: "code", title: "Code" },
    });

    const noId = await owner.get("/api/document");
    expect(noId.status()).toBe(400);
    expectError(await noId.json(), "bad_request:api");

    const unknown = await owner.get(`/api/document?id=${crypto.randomUUID()}`);
    expect(unknown.status()).toBe(404);
    expectError(await unknown.json(), "not_found:document");

    const othersGet = await other.get(`/api/document?id=${id}`);
    expect(othersGet.status()).toBe(403);
    expectError(await othersGet.json(), "forbidden:document");

    const othersPost = await other.post(`/api/document?id=${id}`, {
      data: { content: "Theirs", kind: "code", title: "Code" },
    });
    expect(othersPost.status()).toBe(403);
    expectError(await othersPost.json(), "forbidden:document");

    const postNoId = await owner.post("/api/document", {
      data: { content: "x", kind: "text", title: "t" },
    });
    expect(postNoId.status()).toBe(400);
    expectError(await postNoId.json(), "bad_request:api");

    const badBody = await owner.post(`/api/document?id=${id}`, {
      data: { content: "x", kind: "video", title: "t" },
    });
    expect(badBody.status()).toBe(400);
    expectError(await badBody.json(), "bad_request:api");

    const noTimestamp = await owner.delete(`/api/document?id=${id}`);
    expect(noTimestamp.status()).toBe(400);
    expectError(await noTimestamp.json(), "bad_request:api");

    const badTimestamp = await owner.delete(
      `/api/document?id=${id}&timestamp=not-a-date`
    );
    expect(badTimestamp.status()).toBe(400);
    expectError(await badTimestamp.json(), "bad_request:api");

    const othersDelete = await other.delete(
      `/api/document?id=${id}&timestamp=${encodeURIComponent(new Date().toISOString())}`
    );
    expect(othersDelete.status()).toBe(403);
    expectError(await othersDelete.json(), "forbidden:document");
  });
});

test.describe("GET /api/suggestions", () => {
  test("answers the suggestions of an own document", async () => {
    const owner = await guestContext();
    const other = await guestContext();
    const id = crypto.randomUUID();
    const [document] = await (
      await owner.post(`/api/document?id=${id}`, {
        data: { content: "Draft text", kind: "text", title: "Draft" },
      })
    ).json();

    const none = await owner.get(`/api/suggestions?documentId=${id}`);
    expect(none.status()).toBe(200);
    expect(await none.json()).toEqual([]);

    await db()`
      insert into "Suggestion" ("documentId", "documentCreatedAt", "originalText", "suggestedText", "description", "userId", "createdAt")
      values (${id}, ${document.createdAt}, 'Draft', 'Final', 'Use a stronger word', ${document.userId}, now())`;

    const res = await owner.get(`/api/suggestions?documentId=${id}`);
    expect(res.status()).toBe(200);
    const suggestions = await res.json();
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      description: "Use a stronger word",
      documentId: id,
      isResolved: false,
      originalText: "Draft",
      suggestedText: "Final",
      userId: document.userId,
    });

    const forbidden = await other.get(`/api/suggestions?documentId=${id}`);
    expect(forbidden.status()).toBe(403);
    expectError(await forbidden.json(), "forbidden:api");

    const noId = await owner.get("/api/suggestions");
    expect(noId.status()).toBe(400);
    expectError(await noId.json(), "bad_request:api");
  });
});

test.describe("POST /api/files/upload", () => {
  test("stores a PNG and answers a URL that serves it", async () => {
    const ctx = await guestContext();
    const res = await ctx.post("/api/files/upload", {
      multipart: {
        file: { buffer: PNG_BYTES, mimeType: "image/png", name: "my pic.png" },
      },
    });
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({
      contentType: "image/png",
      pathname: expect.stringContaining("my_pic"),
      url: expect.any(String),
    });
    const file = await ctx.get(data.url);
    expect(file.status()).toBe(200);
    expect(file.headers()["content-type"]).toContain("image/png");
    expect(Buffer.compare(await file.body(), PNG_BYTES)).toBe(0);
  });

  test("refuses a missing file, a wrong type or a file over 5 MB", async () => {
    const ctx = await guestContext();

    const noFile = await ctx.post("/api/files/upload", {
      multipart: { other: "value" },
    });
    expect(noFile.status()).toBe(400);
    expect(await noFile.json()).toEqual({ error: "No file uploaded" });

    const wrongType = await ctx.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: Buffer.from("hello"),
          mimeType: "text/plain",
          name: "a.txt",
        },
      },
    });
    expect(wrongType.status()).toBe(400);
    expect(await wrongType.json()).toEqual({
      error: "File type should be JPEG or PNG",
    });

    const tooBig = await ctx.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
          mimeType: "image/png",
          name: "big.png",
        },
      },
    });
    expect(tooBig.status()).toBe(400);
    expect(await tooBig.json()).toEqual({
      error: "File size should be less than 5MB",
    });
  });
});

test.describe("Chat ownership in the database", () => {
  test("a chat belongs to the guest who created it", async () => {
    const ctx = await guestContext();
    const { chatId } = await createChat(ctx);
    const data = await (await ctx.get(`/api/messages?chatId=${chatId}`)).json();
    expect(await userIdOfChat(chatId)).toBe(data.userId);
  });
});
