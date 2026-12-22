import { expect, test } from "@playwright/test";
import { guestClient, tinyPng } from "../support/api";

// File upload: POST /api/files/upload (multipart), its checks and its result.
// The chat input's preview is not pinned: on Next.js, next/image refuses the
// local stand-in's host, which no user of the deployed app meets.

test.describe("POST /api/files/upload", () => {
  test("stores a PNG and answers where to read it", async () => {
    const client = await guestClient();
    const response = await client.post("/api/files/upload", {
      multipart: {
        file: { buffer: tinyPng, mimeType: "image/png", name: "pixel.png" },
      },
    });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    const body = await response.json();
    expect(body).toMatchObject({
      contentType: "image/png",
      pathname: "pixel.png",
      url: expect.any(String),
    });
    const file = await client.get(body.url);
    expect(file.status()).toBe(200);
    expect(file.headers()["content-type"]).toContain("image/png");
    expect(Buffer.compare(await file.body(), tinyPng)).toBe(0);
  });

  test("makes the file name safe", async () => {
    const client = await guestClient();
    const response = await client.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: tinyPng,
          mimeType: "image/png",
          name: "my pic (1).png",
        },
      },
    });
    expect(response.status()).toBe(200);
    expect((await response.json()).pathname).toBe("my_pic__1_.png");
  });

  test("refuses another file type", async () => {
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

  test("refuses a form with no file", async () => {
    const client = await guestClient();
    const response = await client.post("/api/files/upload", {
      multipart: { other: "x" },
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "No file uploaded" });
  });
});
