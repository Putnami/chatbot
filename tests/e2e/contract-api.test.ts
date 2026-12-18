import { expect, test } from "@playwright/test";
import {
  chatRequestBody,
  createChat,
  expectChatbotError,
  newGuest,
  parseUiStream,
} from "../support/http";

// Characterization of the HTTP contract of each API route: status, body
// shape and ownership rules, with a guest session (mock models).

test.describe("POST /api/chat: the UI message stream", () => {
  test("streams the mock reply with the AI SDK UI message stream protocol", async () => {
    const ctx = await newGuest();
    const { res, stream } = await createChat(ctx, "Hello there");
    expect(res.headers()["content-type"]).toContain("text/event-stream");
    expect(res.headers()["x-vercel-ai-ui-message-stream"]).toBe("v1");
    expect(stream.done).toBe(true);

    const types = stream.events.map((e) => e.type);
    expect(types).toContain("start");
    expect(types).toContain("text-start");
    expect(types).toContain("text-delta");
    expect(types).toContain("text-end");
    expect(types).toContain("finish");
    expect(types).toContain("data-chat-title");
    expect(types.indexOf("start")).toBeLessThan(types.indexOf("text-delta"));

    const waiting = stream.events.find((e) => e.type === "data-waiting-status");
    expect(waiting?.transient).toBe(true);

    const text = stream.events
      .filter((e) => e.type === "text-delta")
      .map((e) => e.delta)
      .join("");
    expect(text.trim()).toBe("Hello! How can I help you today?");

    const title = stream.events.find((e) => e.type === "data-chat-title");
    expect(title?.data).toBe("Test Conversation");
  });

  test("persists the chat, its title and both messages", async () => {
    const ctx = await newGuest();
    const { id, messageId } = await createChat(ctx, "What is the weather?");

    await expect
      .poll(async () => {
        const res = await ctx.get(`/api/messages?chatId=${id}`);
        return (await res.json()).messages?.length;
      })
      .toBe(2);

    const res = await ctx.get(`/api/messages?chatId=${id}`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.isReadonly).toBe(false);
    expect(body.visibility).toBe("private");
    expect(typeof body.userId).toBe("string");
    expect(body.messages[0]).toMatchObject({
      id: messageId,
      parts: [{ text: "What is the weather?", type: "text" }],
      role: "user",
    });
    expect(body.messages[1].role).toBe("assistant");
    expect(
      body.messages[1].parts
        .filter((p: { type: string }) => p.type === "text")
        .map((p: { text: string }) => p.text)
        .join("")
        .trim()
    ).toBe("The weather in San Francisco is sunny and 72°F.");
    expect(typeof body.messages[0].metadata?.createdAt).toBe("string");

    await expect
      .poll(async () => {
        const history = await (await ctx.get("/api/history")).json();
        return history.chats.find((c: { id: string }) => c.id === id)?.title;
      })
      .toBe("Test Conversation");
  });

  test("a second message continues the same chat", async () => {
    const ctx = await newGuest();
    const { id } = await createChat(ctx, "Hello there");
    const res = await ctx.post("/api/chat", {
      data: chatRequestBody(id, "And again"),
    });
    expect(res.status()).toBe(200);
    expect(parseUiStream(await res.text()).done).toBe(true);
    await expect
      .poll(
        async () =>
          (await (await ctx.get(`/api/messages?chatId=${id}`)).json()).messages
            .length
      )
      .toBe(4);
  });

  test("rejects an invalid body with 400 bad_request:api", async () => {
    const ctx = await newGuest();
    await expectChatbotError(
      await ctx.post("/api/chat", { data: { id: "not-a-uuid" } }),
      400,
      "bad_request:api"
    );
    await expectChatbotError(
      await ctx.post("/api/chat", {
        data: chatRequestBody(crypto.randomUUID(), ""),
      }),
      400,
      "bad_request:api"
    );
    await expectChatbotError(
      await ctx.post("/api/chat", {
        data: "{not json",
        headers: { "content-type": "application/json" },
      }),
      400,
      "bad_request:api"
    );
  });

  test("refuses to post to another user's chat with 403 forbidden:chat", async () => {
    const owner = await newGuest();
    const other = await newGuest();
    const { id } = await createChat(owner);
    await expectChatbotError(
      await other.post("/api/chat", { data: chatRequestBody(id, "intrusion") }),
      403,
      "forbidden:chat"
    );
  });

  test("GET /api/chat/:id/stream answers 204 (no resumable stream without Redis)", async () => {
    const ctx = await newGuest();
    const res = await ctx.get(`/api/chat/${crypto.randomUUID()}/stream`);
    expect(res.status()).toBe(204);
    expect(await res.text()).toBe("");
  });
});

test.describe("DELETE /api/chat", () => {
  test("requires id", async () => {
    const ctx = await newGuest();
    await expectChatbotError(
      await ctx.delete("/api/chat"),
      400,
      "bad_request:api"
    );
  });

  test("refuses another user's chat, deletes one's own", async () => {
    const owner = await newGuest();
    const other = await newGuest();
    const { id } = await createChat(owner);
    await expectChatbotError(
      await other.delete(`/api/chat?id=${id}`),
      403,
      "forbidden:chat"
    );

    const res = await owner.delete(`/api/chat?id=${id}`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      id,
      title: expect.any(String),
      visibility: "private",
    });

    const after = await (await owner.get(`/api/messages?chatId=${id}`)).json();
    expect(after).toEqual({
      isReadonly: false,
      messages: [],
      userId: null,
      visibility: "private",
    });
  });

  test("an unknown id answers 403 forbidden:chat", async () => {
    const ctx = await newGuest();
    await expectChatbotError(
      await ctx.delete(`/api/chat?id=${crypto.randomUUID()}`),
      403,
      "forbidden:chat"
    );
  });
});

test.describe("/api/history", () => {
  test("lists the user's chats, newest first, with hasMore", async () => {
    const ctx = await newGuest();
    const empty = await ctx.get("/api/history");
    expect(empty.status()).toBe(200);
    expect(await empty.json()).toEqual({ chats: [], hasMore: false });

    const first = await createChat(ctx);
    const second = await createChat(ctx);
    const body = await (await ctx.get("/api/history?limit=1")).json();
    expect(body.hasMore).toBe(true);
    expect(body.chats).toHaveLength(1);
    expect(body.chats[0]).toMatchObject({
      id: second.id,
      visibility: "private",
    });
    expect(typeof body.chats[0].createdAt).toBe("string");
    expect(typeof body.chats[0].userId).toBe("string");

    const page2 = await (
      await ctx.get(`/api/history?limit=1&ending_before=${second.id}`)
    ).json();
    expect(page2.chats.map((c: { id: string }) => c.id)).toEqual([first.id]);

    const after = await (
      await ctx.get(`/api/history?limit=5&starting_after=${first.id}`)
    ).json();
    expect(after.chats.map((c: { id: string }) => c.id)).toEqual([second.id]);
  });

  test("refuses starting_after with ending_before", async () => {
    const ctx = await newGuest();
    const body = await expectChatbotError(
      await ctx.get("/api/history?starting_after=a&ending_before=b"),
      400,
      "bad_request:api"
    );
    expect(body.cause).toBe(
      "Only one of starting_after or ending_before can be provided."
    );
  });

  test("does not show other users' chats", async () => {
    const owner = await newGuest();
    const other = await newGuest();
    await createChat(owner);
    expect((await (await other.get("/api/history")).json()).chats).toEqual([]);
  });

  test("DELETE removes all the user's chats", async () => {
    const ctx = await newGuest();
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

test.describe("/api/messages", () => {
  test("requires chatId", async () => {
    const ctx = await newGuest();
    const res = await ctx.get("/api/messages");
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: "chatId required" });
  });

  test("answers an empty, writable chat for an unknown id", async () => {
    const ctx = await newGuest();
    const res = await ctx.get(`/api/messages?chatId=${crypto.randomUUID()}`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({
      isReadonly: false,
      messages: [],
      userId: null,
      visibility: "private",
    });
  });

  test("refuses another user's private chat with 403", async () => {
    const owner = await newGuest();
    const other = await newGuest();
    const { id } = await createChat(owner);
    const res = await other.get(`/api/messages?chatId=${id}`);
    expect(res.status()).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
  });
});

test.describe("GET /api/models", () => {
  test("answers the curated capabilities, cacheable for a day", async () => {
    const ctx = await newGuest();
    const res = await ctx.get("/api/models");
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("max-age=86400");
    const body = await res.json();
    expect(body["moonshotai/kimi-k2.5"]).toMatchObject({
      reasoning: expect.any(Boolean),
      tools: expect.any(Boolean),
      vision: expect.any(Boolean),
    });
    expect(Object.keys(body)).toEqual(
      expect.arrayContaining(["deepseek/deepseek-v3.2", "moonshotai/kimi-k2.5"])
    );
  });
});

test.describe("/api/vote", () => {
  test("validates its inputs", async () => {
    const ctx = await newGuest();
    await expectChatbotError(
      await ctx.get("/api/vote"),
      400,
      "bad_request:api"
    );
    await expectChatbotError(
      await ctx.get(`/api/vote?chatId=${crypto.randomUUID()}`),
      404,
      "not_found:chat"
    );
    await expectChatbotError(
      await ctx.patch("/api/vote", { data: { chatId: "x" } }),
      400,
      "bad_request:api"
    );
    await expectChatbotError(
      await ctx.patch("/api/vote", {
        data: {
          chatId: crypto.randomUUID(),
          messageId: crypto.randomUUID(),
          type: "up",
        },
      }),
      404,
      "not_found:vote"
    );
  });

  test("votes up then down on a message of one's chat", async () => {
    const ctx = await newGuest();
    const { id } = await createChat(ctx);
    await expect
      .poll(
        async () =>
          (await (await ctx.get(`/api/messages?chatId=${id}`)).json()).messages
            .length
      )
      .toBe(2);
    const { messages } = await (
      await ctx.get(`/api/messages?chatId=${id}`)
    ).json();
    const assistantId = messages[1].id;

    expect(await (await ctx.get(`/api/vote?chatId=${id}`)).json()).toEqual([]);

    const up = await ctx.patch("/api/vote", {
      data: { chatId: id, messageId: assistantId, type: "up" },
    });
    expect(up.status()).toBe(200);
    expect(await up.text()).toBe("Message voted");
    expect(await (await ctx.get(`/api/vote?chatId=${id}`)).json()).toEqual([
      { chatId: id, isUpvoted: true, messageId: assistantId },
    ]);

    await ctx.patch("/api/vote", {
      data: { chatId: id, messageId: assistantId, type: "down" },
    });
    expect(await (await ctx.get(`/api/vote?chatId=${id}`)).json()).toEqual([
      { chatId: id, isUpvoted: false, messageId: assistantId },
    ]);

    await expectChatbotError(
      await ctx.patch("/api/vote", {
        data: { chatId: id, messageId: crypto.randomUUID(), type: "up" },
      }),
      404,
      "not_found:vote"
    );
  });

  test("refuses another user's chat with 403 forbidden:vote", async () => {
    const owner = await newGuest();
    const other = await newGuest();
    const { id, messageId } = await createChat(owner);
    await expectChatbotError(
      await other.get(`/api/vote?chatId=${id}`),
      403,
      "forbidden:vote"
    );
    await expectChatbotError(
      await other.patch("/api/vote", {
        data: { chatId: id, messageId, type: "up" },
      }),
      403,
      "forbidden:vote"
    );
  });
});

test.describe("/api/document", () => {
  test("validates its inputs", async () => {
    const ctx = await newGuest();
    const missing = await expectChatbotError(
      await ctx.get("/api/document"),
      400,
      "bad_request:api"
    );
    expect(missing.cause).toBe("Parameter id is missing");
    await expectChatbotError(
      await ctx.get(`/api/document?id=${crypto.randomUUID()}`),
      404,
      "not_found:document"
    );
    const noId = await expectChatbotError(
      await ctx.post("/api/document", {
        data: { content: "x", kind: "text", title: "t" },
      }),
      400,
      "bad_request:api"
    );
    expect(noId.cause).toBe("Parameter id is required.");
    const badBody = await expectChatbotError(
      await ctx.post(`/api/document?id=${crypto.randomUUID()}`, {
        data: { kind: "nope" },
      }),
      400,
      "bad_request:api"
    );
    expect(badBody.cause).toBe("Invalid request body.");
    await expectChatbotError(
      await ctx.delete("/api/document"),
      400,
      "bad_request:api"
    );
    const noTs = await expectChatbotError(
      await ctx.delete(`/api/document?id=${crypto.randomUUID()}`),
      400,
      "bad_request:api"
    );
    expect(noTs.cause).toBe("Parameter timestamp is required.");
  });

  test("saves versions, edits the latest, lists and deletes after a timestamp", async () => {
    const ctx = await newGuest();
    const id = crypto.randomUUID();

    const v1 = await ctx.post(`/api/document?id=${id}`, {
      data: { content: "first", kind: "text", title: "Doc" },
    });
    expect(v1.status()).toBe(200);
    const [saved] = await v1.json();
    expect(saved).toMatchObject({
      content: "first",
      id,
      kind: "text",
      title: "Doc",
    });
    expect(typeof saved.createdAt).toBe("string");
    expect(typeof saved.userId).toBe("string");

    await new Promise((r) => setTimeout(r, 20));
    const v2 = await ctx.post(`/api/document?id=${id}`, {
      data: { content: "second", kind: "text", title: "Doc" },
    });
    const [second] = await v2.json();

    const manual = await ctx.post(`/api/document?id=${id}`, {
      data: {
        content: "second, edited",
        isManualEdit: true,
        kind: "text",
        title: "Doc",
      },
    });
    expect(manual.status()).toBe(200);
    const [edited] = await manual.json();
    expect(edited.content).toBe("second, edited");
    expect(edited.createdAt).toBe(second.createdAt);

    const list = await ctx.get(`/api/document?id=${id}`);
    expect(list.status()).toBe(200);
    const docs = await list.json();
    expect(docs.map((d: { content: string }) => d.content)).toEqual([
      "first",
      "second, edited",
    ]);

    const del = await ctx.delete(
      `/api/document?id=${id}&timestamp=${encodeURIComponent(saved.createdAt)}`
    );
    expect(del.status()).toBe(200);
    const deleted = await del.json();
    expect(deleted.map((d: { content: string }) => d.content)).toEqual([
      "second, edited",
    ]);
    const left = await (await ctx.get(`/api/document?id=${id}`)).json();
    expect(left.map((d: { content: string }) => d.content)).toEqual(["first"]);

    await expectChatbotError(
      await ctx.delete(`/api/document?id=${id}&timestamp=not-a-date`),
      400,
      "bad_request:api"
    );
  });

  test("refuses another user's document with 403 forbidden:document", async () => {
    const owner = await newGuest();
    const other = await newGuest();
    const id = crypto.randomUUID();
    await owner.post(`/api/document?id=${id}`, {
      data: { content: "mine", kind: "code", title: "Code" },
    });
    await expectChatbotError(
      await other.get(`/api/document?id=${id}`),
      403,
      "forbidden:document"
    );
    await expectChatbotError(
      await other.post(`/api/document?id=${id}`, {
        data: { content: "theirs", kind: "code", title: "Code" },
      }),
      403,
      "forbidden:document"
    );
    await expectChatbotError(
      await other.delete(
        `/api/document?id=${id}&timestamp=${encodeURIComponent(new Date(0).toISOString())}`
      ),
      403,
      "forbidden:document"
    );
  });
});

test.describe("GET /api/suggestions", () => {
  test("requires documentId", async () => {
    const ctx = await newGuest();
    await expectChatbotError(
      await ctx.get("/api/suggestions"),
      400,
      "bad_request:api"
    );
  });

  test("answers [] for a document without suggestions", async () => {
    const ctx = await newGuest();
    const res = await ctx.get(
      `/api/suggestions?documentId=${crypto.randomUUID()}`
    );
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual([]);
  });
});
