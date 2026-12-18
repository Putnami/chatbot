import { expect, test } from "@playwright/test";
import {
  db,
  guestContext,
  PNG_BYTES,
  sendChat,
  uuid,
  waitForMessages,
} from "../oracle";

function expectError(json: Record<string, unknown>, code: string) {
  expect(json.code).toBe(code);
  expect(typeof json.message).toBe("string");
}

test.describe("Oracle: /api/chat", () => {
  test("POST with an invalid body answers 400 bad_request:api", async ({
    browser,
  }) => {
    const context = await guestContext(browser);
    const response = await context.request.post("/api/chat", {
      data: { id: "not-a-uuid" },
    });
    expect(response.status()).toBe(400);
    expectError(await response.json(), "bad_request:api");
    await context.close();
  });

  test("POST to another user's chat answers 403 forbidden:chat", async ({
    browser,
  }) => {
    const owner = await guestContext(browser);
    const other = await guestContext(browser);
    const chatId = uuid();
    await sendChat(owner.request, { chatId });
    const { response } = await sendChat(other.request, { chatId });
    expect(response.status()).toBe(403);
    expectError(await response.json(), "forbidden:chat");
    await owner.close();
    await other.close();
  });

  test("DELETE without id answers 400, another user's chat 403, own chat 200", async ({
    browser,
  }) => {
    const owner = await guestContext(browser);
    const other = await guestContext(browser);
    const chatId = uuid();
    await sendChat(owner.request, { chatId });
    await waitForMessages(owner.request, chatId, 2);

    const missing = await owner.request.delete("/api/chat");
    expect(missing.status()).toBe(400);
    expectError(await missing.json(), "bad_request:api");

    const forbidden = await other.request.delete(`/api/chat?id=${chatId}`);
    expect(forbidden.status()).toBe(403);
    expectError(await forbidden.json(), "forbidden:chat");

    const deleted = await owner.request.delete(`/api/chat?id=${chatId}`);
    expect(deleted.status()).toBe(200);
    const json = await deleted.json();
    expect(json.id).toBe(chatId);

    const after = await owner.request.get(`/api/messages?chatId=${chatId}`);
    expect((await after.json()).messages).toEqual([]);
    await owner.close();
    await other.close();
  });

  test("GET /api/chat/:id/stream answers 204 without Redis", async ({
    browser,
  }) => {
    const context = await guestContext(browser);
    const response = await context.request.get(`/api/chat/${uuid()}/stream`);
    expect(response.status()).toBe(204);
    await context.close();
  });
});

test.describe("Oracle: /api/messages", () => {
  test("GET without chatId answers 400", async ({ browser }) => {
    const context = await guestContext(browser);
    const response = await context.request.get("/api/messages");
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "chatId required" });
    await context.close();
  });

  test("GET for an unknown chat answers an empty private chat", async ({
    browser,
  }) => {
    const context = await guestContext(browser);
    const response = await context.request.get(
      `/api/messages?chatId=${uuid()}`
    );
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      isReadonly: false,
      messages: [],
      userId: null,
      visibility: "private",
    });
    await context.close();
  });

  test("GET answers the owner's messages, 403 to another user on a private chat", async ({
    browser,
  }) => {
    const owner = await guestContext(browser);
    const other = await guestContext(browser);
    const chatId = uuid();
    await sendChat(owner.request, { chatId, text: "Hello oracle" });
    const json = await waitForMessages(owner.request, chatId, 2);
    expect(json.isReadonly).toBe(false);
    expect(json.visibility).toBe("private");
    expect(typeof json.userId).toBe("string");
    expect(json.messages[0].role).toBe("user");
    expect(json.messages[0].parts).toEqual([
      { text: "Hello oracle", type: "text" },
    ]);
    expect(json.messages[1].role).toBe("assistant");
    expect(JSON.stringify(json.messages[1].parts)).toContain(
      "Hello! How can I help you today?"
    );

    const forbidden = await other.request.get(`/api/messages?chatId=${chatId}`);
    expect(forbidden.status()).toBe(403);
    expect(await forbidden.json()).toEqual({ error: "forbidden" });
    await owner.close();
    await other.close();
  });

  test("a public chat is readable, read-only, by another user", async ({
    browser,
  }) => {
    const owner = await guestContext(browser);
    const other = await guestContext(browser);
    const chatId = uuid();
    await sendChat(owner.request, { chatId, visibility: "public" });
    await waitForMessages(owner.request, chatId, 2);
    const response = await other.request.get(`/api/messages?chatId=${chatId}`);
    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.isReadonly).toBe(true);
    expect(json.visibility).toBe("public");
    expect(json.messages).toHaveLength(2);
    await owner.close();
    await other.close();
  });
});

test.describe("Oracle: /api/history", () => {
  test("GET answers the user's chats, newest first, with hasMore", async ({
    browser,
  }) => {
    const context = await guestContext(browser);
    const empty = await context.request.get("/api/history");
    expect(empty.status()).toBe(200);
    expect(await empty.json()).toEqual({ chats: [], hasMore: false });

    const first = uuid();
    const second = uuid();
    await sendChat(context.request, { chatId: first });
    await waitForMessages(context.request, first, 2);
    await sendChat(context.request, { chatId: second });
    await waitForMessages(context.request, second, 2);

    await expect
      .poll(async () => {
        const json = await (await context.request.get("/api/history")).json();
        return json.chats.map((c: { title: string }) => c.title);
      })
      .toEqual(["Test Conversation", "Test Conversation"]);
    const page1 = await context.request.get("/api/history?limit=1");
    const json1 = await page1.json();
    expect(json1.hasMore).toBe(true);
    expect(json1.chats.map((c: { id: string }) => c.id)).toEqual([second]);
    expect(json1.chats[0].title).toBe("Test Conversation");
    expect(json1.chats[0].visibility).toBe("private");

    const page2 = await context.request.get(
      `/api/history?limit=1&ending_before=${second}`
    );
    const json2 = await page2.json();
    expect(json2.chats.map((c: { id: string }) => c.id)).toEqual([first]);
    expect(json2.hasMore).toBe(false);
    await context.close();
  });

  test("GET with starting_after and ending_before answers 400", async ({
    browser,
  }) => {
    const context = await guestContext(browser);
    const response = await context.request.get(
      "/api/history?starting_after=a&ending_before=b"
    );
    expect(response.status()).toBe(400);
    expectError(await response.json(), "bad_request:api");
    await context.close();
  });

  test("DELETE removes every chat of the user", async ({ browser }) => {
    const context = await guestContext(browser);
    const chatId = uuid();
    await sendChat(context.request, { chatId });
    await waitForMessages(context.request, chatId, 2);
    const response = await context.request.delete("/api/history");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ deletedCount: 1 });
    const after = await context.request.get("/api/history");
    expect((await after.json()).chats).toEqual([]);
    await context.close();
  });
});

test.describe("Oracle: /api/models", () => {
  test("GET answers the capabilities of the curated models, cacheable", async ({
    browser,
  }) => {
    const context = await guestContext(browser);
    const response = await context.request.get("/api/models");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("max-age=86400");
    const json = await response.json();
    expect(Object.keys(json)).toContain("moonshotai/kimi-k2.5");
    expect(Object.keys(json)).toContain("deepseek/deepseek-v3.2");
    await context.close();
  });
});

test.describe("Oracle: /api/vote", () => {
  test("the vote contract", async ({ browser }) => {
    const owner = await guestContext(browser);
    const other = await guestContext(browser);
    const chatId = uuid();
    await sendChat(owner.request, { chatId });
    const { messages } = await waitForMessages(owner.request, chatId, 2);
    const assistantId = messages[1].id;

    const missing = await owner.request.get("/api/vote");
    expect(missing.status()).toBe(400);
    expectError(await missing.json(), "bad_request:api");

    const unknown = await owner.request.get(`/api/vote?chatId=${uuid()}`);
    expect(unknown.status()).toBe(404);
    expectError(await unknown.json(), "not_found:chat");

    const none = await owner.request.get(`/api/vote?chatId=${chatId}`);
    expect(none.status()).toBe(200);
    expect(await none.json()).toEqual([]);

    const invalid = await owner.request.patch("/api/vote", {
      data: { chatId },
    });
    expect(invalid.status()).toBe(400);
    expectError(await invalid.json(), "bad_request:api");

    const unknownMessage = await owner.request.patch("/api/vote", {
      data: { chatId, messageId: uuid(), type: "up" },
    });
    expect(unknownMessage.status()).toBe(404);
    expectError(await unknownMessage.json(), "not_found:vote");

    const up = await owner.request.patch("/api/vote", {
      data: { chatId, messageId: assistantId, type: "up" },
    });
    expect(up.status()).toBe(200);
    expect(await up.text()).toBe("Message voted");

    const votes = await owner.request.get(`/api/vote?chatId=${chatId}`);
    expect(await votes.json()).toEqual([
      { chatId, isUpvoted: true, messageId: assistantId },
    ]);

    await owner.request.patch("/api/vote", {
      data: { chatId, messageId: assistantId, type: "down" },
    });
    const down = await owner.request.get(`/api/vote?chatId=${chatId}`);
    expect(await down.json()).toEqual([
      { chatId, isUpvoted: false, messageId: assistantId },
    ]);

    const forbiddenGet = await other.request.get(`/api/vote?chatId=${chatId}`);
    expect(forbiddenGet.status()).toBe(403);
    expectError(await forbiddenGet.json(), "forbidden:vote");

    const forbiddenPatch = await other.request.patch("/api/vote", {
      data: { chatId, messageId: assistantId, type: "up" },
    });
    expect(forbiddenPatch.status()).toBe(403);
    expectError(await forbiddenPatch.json(), "forbidden:vote");
    await owner.close();
    await other.close();
  });
});

test.describe("Oracle: /api/document", () => {
  test("the document contract", async ({ browser }) => {
    const owner = await guestContext(browser);
    const other = await guestContext(browser);
    const id = uuid();

    const getMissing = await owner.request.get("/api/document");
    expect(getMissing.status()).toBe(400);
    expectError(await getMissing.json(), "bad_request:api");

    const postMissing = await owner.request.post("/api/document", {
      data: {},
    });
    expect(postMissing.status()).toBe(400);
    expectError(await postMissing.json(), "bad_request:api");

    const invalid = await owner.request.post(`/api/document?id=${id}`, {
      data: { content: "x", kind: "video", title: "t" },
    });
    expect(invalid.status()).toBe(400);
    expectError(await invalid.json(), "bad_request:api");

    const notFound = await owner.request.get(`/api/document?id=${id}`);
    expect(notFound.status()).toBe(404);
    expectError(await notFound.json(), "not_found:document");

    const created = await owner.request.post(`/api/document?id=${id}`, {
      data: { content: "First", kind: "text", title: "Doc" },
    });
    expect(created.status()).toBe(200);
    const [createdDoc] = await created.json();
    expect(createdDoc).toMatchObject({
      content: "First",
      id,
      kind: "text",
      title: "Doc",
    });

    const version2 = await owner.request.post(`/api/document?id=${id}`, {
      data: { content: "Second", kind: "text", title: "Doc" },
    });
    expect(version2.status()).toBe(200);

    const manual = await owner.request.post(`/api/document?id=${id}`, {
      data: {
        content: "Second, edited",
        isManualEdit: true,
        kind: "text",
        title: "Doc",
      },
    });
    expect(manual.status()).toBe(200);

    const list = await owner.request.get(`/api/document?id=${id}`);
    expect(list.status()).toBe(200);
    const versions = await list.json();
    expect(versions.map((d: { content: string }) => d.content)).toEqual([
      "First",
      "Second, edited",
    ]);

    const forbidden = await other.request.get(`/api/document?id=${id}`);
    expect(forbidden.status()).toBe(403);
    expectError(await forbidden.json(), "forbidden:document");

    const forbiddenPost = await other.request.post(`/api/document?id=${id}`, {
      data: { content: "Hijack", kind: "text", title: "Doc" },
    });
    expect(forbiddenPost.status()).toBe(403);
    expectError(await forbiddenPost.json(), "forbidden:document");

    const noTimestamp = await owner.request.delete(`/api/document?id=${id}`);
    expect(noTimestamp.status()).toBe(400);
    expectError(await noTimestamp.json(), "bad_request:api");

    const badTimestamp = await owner.request.delete(
      `/api/document?id=${id}&timestamp=not-a-date`
    );
    expect(badTimestamp.status()).toBe(400);
    expectError(await badTimestamp.json(), "bad_request:api");

    const after = new Date(
      new Date(versions[0].createdAt).getTime() + 1
    ).toISOString();
    const deleted = await owner.request.delete(
      `/api/document?id=${id}&timestamp=${after}`
    );
    expect(deleted.status()).toBe(200);
    expect(await deleted.json()).toHaveLength(1);

    const remaining = await owner.request.get(`/api/document?id=${id}`);
    expect(
      (await remaining.json()).map((d: { content: string }) => d.content)
    ).toEqual(["First"]);
    await owner.close();
    await other.close();
  });
});

test.describe("Oracle: /api/suggestions", () => {
  test("the suggestions contract", async ({ browser }) => {
    const owner = await guestContext(browser);
    const other = await guestContext(browser);
    const id = uuid();

    const missing = await owner.request.get("/api/suggestions");
    expect(missing.status()).toBe(400);
    expectError(await missing.json(), "bad_request:api");

    const none = await owner.request.get(`/api/suggestions?documentId=${id}`);
    expect(none.status()).toBe(200);
    expect(await none.json()).toEqual([]);

    const created = await owner.request.post(`/api/document?id=${id}`, {
      data: { content: "Some text", kind: "text", title: "Doc" },
    });
    const [doc] = await created.json();
    await db()`
      insert into "Suggestion" ("documentId", "documentCreatedAt", "originalText", "suggestedText", "description", "isResolved", "userId", "createdAt")
      values (${id}, ${doc.createdAt}, 'Some', 'Any', 'Better word', false, ${doc.userId}, now())
    `;

    const list = await owner.request.get(`/api/suggestions?documentId=${id}`);
    expect(list.status()).toBe(200);
    const suggestions = await list.json();
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      description: "Better word",
      documentId: id,
      originalText: "Some",
      suggestedText: "Any",
    });

    const forbidden = await other.request.get(
      `/api/suggestions?documentId=${id}`
    );
    expect(forbidden.status()).toBe(403);
    expectError(await forbidden.json(), "forbidden:api");
    await owner.close();
    await other.close();
  });
});

test.describe("Oracle: /api/files/upload", () => {
  test("a PNG is stored and served back at the returned URL", async ({
    browser,
  }) => {
    const context = await guestContext(browser);
    const response = await context.request.post("/api/files/upload", {
      multipart: {
        file: { buffer: PNG_BYTES, mimeType: "image/png", name: "pixel.png" },
      },
    });
    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.contentType).toBe("image/png");
    expect(json.pathname).toContain("pixel");
    expect(json.pathname).toMatch(/\.png$/);
    expect(typeof json.url).toBe("string");

    const file = await context.request.get(json.url);
    expect(file.status()).toBe(200);
    expect(Buffer.from(await file.body()).equals(PNG_BYTES)).toBe(true);
    await context.close();
  });

  test("a file that is not JPEG or PNG answers 400", async ({ browser }) => {
    const context = await guestContext(browser);
    const response = await context.request.post("/api/files/upload", {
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
    await context.close();
  });

  test("a PNG over 5 MB answers 400", async ({ browser }) => {
    const context = await guestContext(browser);
    const big = Buffer.concat([PNG_BYTES, Buffer.alloc(5 * 1024 * 1024 + 1)]);
    const response = await context.request.post("/api/files/upload", {
      multipart: {
        file: { buffer: big, mimeType: "image/png", name: "big.png" },
      },
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "File size should be less than 5MB",
    });
    await context.close();
  });

  test("a form without a file answers 400", async ({ browser }) => {
    const context = await guestContext(browser);
    const response = await context.request.post("/api/files/upload", {
      multipart: { other: "value" },
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "No file uploaded" });
    await context.close();
  });
});
