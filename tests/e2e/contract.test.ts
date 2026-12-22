import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  anonymousClient,
  createChat,
  expectRedirect,
  guestClient,
  locationOf,
  ownerOfChat,
  sql,
} from "../support/api";

// HTTP contract of the API routes: status, content type, body shape, auth.

test.describe("API without a session", () => {
  for (const path of [
    "/api/history",
    "/api/vote?chatId=x",
    "/api/document?id=x",
    "/api/suggestions?documentId=x",
    "/api/messages?chatId=x",
    "/api/models",
  ]) {
    test(`GET ${path} sends an anonymous visitor to the guest sign-in`, async () => {
      const client = await anonymousClient();
      const response = await client.get(path, { maxRedirects: 0 });
      expectRedirect(response);
      expect(locationOf(response)).toBe(
        `/api/auth/guest?redirectUrl=${encodeURIComponent(path.split("?")[0])}`
      );
    });
  }
});

test.describe("GET /api/models", () => {
  test("returns the model capabilities, cacheable", async () => {
    const client = await guestClient();
    const response = await client.get("/api/models");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    expect(response.headers()["cache-control"]).toContain("max-age=86400");
    const body = await response.json();
    expect(typeof body).toBe("object");
    expect(body["moonshotai/kimi-k2.5"]).toBeTruthy();
  });
});

test.describe("/api/history", () => {
  test("lists the user's chats, newest first, with pagination", async () => {
    const client = await guestClient();
    const empty = await client.get("/api/history");
    expect(empty.status()).toBe(200);
    expect(empty.headers()["content-type"]).toContain("application/json");
    expect(await empty.json()).toEqual({ chats: [], hasMore: false });

    const first = await createChat(client, "Hello");
    const second = await createChat(client, "Hello again");

    const page = await (await client.get("/api/history?limit=1")).json();
    expect(page.hasMore).toBe(true);
    expect(page.chats).toHaveLength(1);
    expect(page.chats[0].id).toBe(second.chatId);
    expect(page.chats[0]).toMatchObject({
      id: expect.any(String),
      title: expect.any(String),
      visibility: "private",
    });

    const next = await (
      await client.get(`/api/history?limit=1&ending_before=${second.chatId}`)
    ).json();
    expect(next.chats.map((c: { id: string }) => c.id)).toEqual([first.chatId]);
    const newer = await (
      await client.get(`/api/history?starting_after=${first.chatId}`)
    ).json();
    expect(newer.chats.map((c: { id: string }) => c.id)).toEqual([
      second.chatId,
    ]);
  });

  test("refuses both cursors at once", async () => {
    const client = await guestClient();
    const response = await client.get(
      "/api/history?starting_after=a&ending_before=b"
    );
    expect(response.status()).toBe(400);
    expect((await response.json()).code).toBe("bad_request:api");
  });

  test("DELETE removes all of the user's chats", async () => {
    const client = await guestClient();
    await createChat(client, "Hello");
    const response = await client.delete("/api/history");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ deletedCount: 1 });
    expect((await (await client.get("/api/history")).json()).chats).toEqual([]);
  });

  test("does not show another user's chats", async () => {
    const owner = await guestClient();
    await createChat(owner, "Hello");
    const other = await guestClient();
    expect((await (await other.get("/api/history")).json()).chats).toEqual([]);
  });
});

test.describe("/api/chat", () => {
  test("refuses an invalid body", async () => {
    const client = await guestClient();
    const response = await client.post("/api/chat", { data: { id: "nope" } });
    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ code: "bad_request:api" });
  });

  test("refuses to continue another user's chat", async () => {
    const owner = await guestClient();
    const { chatId } = await createChat(owner, "Hello");
    const other = await guestClient();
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
    expect(response.status()).toBe(403);
    expect((await response.json()).code).toBe("forbidden:chat");
  });

  test("DELETE removes a chat, only for its owner", async () => {
    const owner = await guestClient();
    const { chatId } = await createChat(owner, "Hello");

    const missing = await owner.delete("/api/chat");
    expect(missing.status()).toBe(400);

    const other = await guestClient();
    const refused = await other.delete(`/api/chat?id=${chatId}`);
    expect(refused.status()).toBe(403);
    expect((await refused.json()).code).toBe("forbidden:chat");

    const response = await owner.delete(`/api/chat?id=${chatId}`);
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ id: chatId });
    expect((await (await owner.get("/api/history")).json()).chats).toEqual([]);
  });

  test("GET /api/chat/:id/stream answers 204 with no body", async () => {
    const client = await guestClient();
    const { chatId } = await createChat(client, "Hello");
    const response = await client.get(`/api/chat/${chatId}/stream`);
    expect(response.status()).toBe(204);
    expect(await response.text()).toBe("");
  });
});

test.describe("GET /api/messages", () => {
  test("requires chatId", async () => {
    const client = await guestClient();
    const response = await client.get("/api/messages");
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "chatId required" });
  });

  test("answers an empty, writable chat for an unknown id", async () => {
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

  test("returns the saved messages of the user's chat", async () => {
    const client = await guestClient();
    const { chatId, messageId } = await createChat(client, "Hello");
    const body = await (
      await client.get(`/api/messages?chatId=${chatId}`)
    ).json();
    expect(body.isReadonly).toBe(false);
    expect(body.visibility).toBe("private");
    expect(body.userId).toBe(ownerOfChat(chatId));
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0]).toMatchObject({
      id: messageId,
      parts: [{ text: "Hello", type: "text" }],
      role: "user",
    });
    // The app saves the assistant message once the stream ends; its parts are
    // not pinned (the starting app saves them empty).
    expect(body.messages[1].role).toBe("assistant");
  });

  test("hides a private chat from another user", async () => {
    const owner = await guestClient();
    const { chatId } = await createChat(owner, "Hello", "private");
    const other = await guestClient();
    const response = await other.get(`/api/messages?chatId=${chatId}`);
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ error: "forbidden" });
  });

  test("shows a public chat to another user, read-only", async () => {
    const owner = await guestClient();
    const { chatId } = await createChat(owner, "Hello", "public");
    const other = await guestClient();
    const body = await (
      await other.get(`/api/messages?chatId=${chatId}`)
    ).json();
    expect(body.isReadonly).toBe(true);
    expect(body.visibility).toBe("public");
    expect(body.messages).toHaveLength(2);
  });
});

test.describe("/api/vote", () => {
  test("validates its parameters", async () => {
    const client = await guestClient();
    const noChat = await client.get("/api/vote");
    expect(noChat.status()).toBe(400);
    expect((await noChat.json()).code).toBe("bad_request:api");

    const badBody = await client.patch("/api/vote", { data: { chatId: "x" } });
    expect(badBody.status()).toBe(400);
    expect((await badBody.json()).code).toBe("bad_request:api");

    const unknown = await client.get(`/api/vote?chatId=${randomUUID()}`);
    expect(unknown.status()).toBe(404);
    expect((await unknown.json()).code).toBe("not_found:chat");
  });

  test("records an up vote then a down vote on a message", async () => {
    const client = await guestClient();
    const { chatId } = await createChat(client, "Hello");
    const { messages } = await (
      await client.get(`/api/messages?chatId=${chatId}`)
    ).json();
    const assistantId = messages[1].id;

    expect(
      await (await client.get(`/api/vote?chatId=${chatId}`)).json()
    ).toEqual([]);

    const up = await client.patch("/api/vote", {
      data: { chatId, messageId: assistantId, type: "up" },
    });
    expect(up.status()).toBe(200);
    expect(await up.text()).toBe("Message voted");
    expect(
      await (await client.get(`/api/vote?chatId=${chatId}`)).json()
    ).toEqual([{ chatId, isUpvoted: true, messageId: assistantId }]);

    await client.patch("/api/vote", {
      data: { chatId, messageId: assistantId, type: "down" },
    });
    expect(
      await (await client.get(`/api/vote?chatId=${chatId}`)).json()
    ).toEqual([{ chatId, isUpvoted: false, messageId: assistantId }]);

    const wrongMessage = await client.patch("/api/vote", {
      data: { chatId, messageId: randomUUID(), type: "up" },
    });
    expect(wrongMessage.status()).toBe(404);
    expect((await wrongMessage.json()).code).toBe("not_found:vote");
  });

  test("refuses votes on another user's chat", async () => {
    const owner = await guestClient();
    const { chatId, messageId } = await createChat(owner, "Hello");
    const other = await guestClient();
    const read = await other.get(`/api/vote?chatId=${chatId}`);
    expect(read.status()).toBe(403);
    expect((await read.json()).code).toBe("forbidden:vote");
    const write = await other.patch("/api/vote", {
      data: { chatId, messageId, type: "up" },
    });
    expect(write.status()).toBe(403);
    expect((await write.json()).code).toBe("forbidden:vote");
  });
});

test.describe("/api/document", () => {
  test("validates its parameters", async () => {
    const client = await guestClient();
    const responses = await Promise.all([
      client.get("/api/document"),
      client.post("/api/document", { data: {} }),
      client.delete("/api/document"),
      client.delete(`/api/document?id=${randomUUID()}`),
      client.post(`/api/document?id=${randomUUID()}`, {
        data: { kind: "nope" },
      }),
    ]);
    for (const response of responses) {
      expect(response.status()).toBe(400);
      // biome-ignore lint/performance/noAwaitInLoops: reads bodies already received
      expect((await response.json()).code).toBe("bad_request:api");
    }
    const unknown = await client.get(`/api/document?id=${randomUUID()}`);
    expect(unknown.status()).toBe(404);
    expect((await unknown.json()).code).toBe("not_found:document");
  });

  test("saves versions, edits the last one, and deletes after a timestamp", async () => {
    const client = await guestClient();
    const id = randomUUID();
    const created = await client.post(`/api/document?id=${id}`, {
      data: { content: "First", kind: "text", title: "Doc" },
    });
    expect(created.status()).toBe(200);
    expect(await created.json()).toEqual([
      expect.objectContaining({
        content: "First",
        id,
        kind: "text",
        title: "Doc",
      }),
    ]);

    await new Promise((r) => setTimeout(r, 20));
    await client.post(`/api/document?id=${id}`, {
      data: { content: "Second", kind: "text", title: "Doc" },
    });
    let versions = await (await client.get(`/api/document?id=${id}`)).json();
    expect(versions.map((d: { content: string }) => d.content)).toEqual([
      "First",
      "Second",
    ]);

    const edited = await client.post(`/api/document?id=${id}`, {
      data: {
        content: "Second, edited",
        isManualEdit: true,
        kind: "text",
        title: "Doc",
      },
    });
    expect(edited.status()).toBe(200);
    versions = await (await client.get(`/api/document?id=${id}`)).json();
    expect(versions.map((d: { content: string }) => d.content)).toEqual([
      "First",
      "Second, edited",
    ]);

    const deleted = await client.delete(
      `/api/document?id=${id}&timestamp=${encodeURIComponent(versions[0].createdAt)}`
    );
    expect(deleted.status()).toBe(200);
    expect(
      (await deleted.json()).map((d: { content: string }) => d.content)
    ).toEqual(["Second, edited"]);
    versions = await (await client.get(`/api/document?id=${id}`)).json();
    expect(versions.map((d: { content: string }) => d.content)).toEqual([
      "First",
    ]);
  });

  test("refuses another user's document", async () => {
    const owner = await guestClient();
    const id = randomUUID();
    await owner.post(`/api/document?id=${id}`, {
      data: { content: "Mine", kind: "code", title: "Doc" },
    });
    const other = await guestClient();
    const read = await other.get(`/api/document?id=${id}`);
    expect(read.status()).toBe(403);
    expect((await read.json()).code).toBe("forbidden:document");
    const write = await other.post(`/api/document?id=${id}`, {
      data: { content: "Theirs", kind: "code", title: "Doc" },
    });
    expect(write.status()).toBe(403);
  });
});

test.describe("GET /api/suggestions", () => {
  test("requires documentId and answers [] for none", async () => {
    const client = await guestClient();
    const missing = await client.get("/api/suggestions");
    expect(missing.status()).toBe(400);
    expect((await missing.json()).code).toBe("bad_request:api");
    const none = await client.get(
      `/api/suggestions?documentId=${randomUUID()}`
    );
    expect(none.status()).toBe(200);
    expect(await none.json()).toEqual([]);
  });

  test("returns a document's suggestions to its owner only", async () => {
    const owner = await guestClient();
    const id = randomUUID();
    const [doc] = await (
      await owner.post(`/api/document?id=${id}`, {
        data: { content: "Some text", kind: "text", title: "Doc" },
      })
    ).json();
    // Suggestions are written by a model tool only: set one up in the database.
    sql(
      `insert into "Suggestion" ("createdAt", "documentCreatedAt", "documentId", "originalText", "suggestedText", "description", "userId")
       values (now(), '${doc.createdAt}', '${id}', 'Some', 'Any', 'Reword', '${doc.userId}')`
    );
    const mine = await owner.get(`/api/suggestions?documentId=${id}`);
    expect(mine.status()).toBe(200);
    expect(await mine.json()).toEqual([
      expect.objectContaining({
        description: "Reword",
        documentId: id,
        isResolved: false,
        originalText: "Some",
        suggestedText: "Any",
      }),
    ]);
    const other = await guestClient();
    const refused = await other.get(`/api/suggestions?documentId=${id}`);
    expect(refused.status()).toBe(403);
    expect((await refused.json()).code).toBe("forbidden:api");
  });
});
