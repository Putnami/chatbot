import { expect, request, test } from "@playwright/test";
import { newGuest } from "../support/http";

// Characterization of POST /api/files/upload: validation errors, the success
// body the client reads (url, pathname, contentType) and the stored file.

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64"
);

function png(size: number) {
  const buffer = Buffer.alloc(size);
  PNG_1X1.copy(buffer);
  return buffer;
}

test.describe("POST /api/files/upload", () => {
  test("stores a PNG and answers its url, pathname and content type", async () => {
    const ctx = await newGuest();
    const res = await ctx.post("/api/files/upload", {
      multipart: {
        file: { buffer: PNG_1X1, mimeType: "image/png", name: "my photo!.png" },
      },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.contentType).toBe("image/png");
    expect(body.pathname).toContain("my_photo_");
    expect(body.pathname).toMatch(/\.png$/);
    expect(() => new URL(body.url)).not.toThrow();

    const fetcher = await request.newContext();
    const file = await fetcher.get(body.url);
    expect(file.status()).toBe(200);
    expect(file.headers()["content-type"]).toContain("image/png");
    expect(Buffer.from(await file.body()).equals(PNG_1X1)).toBe(true);
  });

  test("accepts a JPEG and a PNG above 1 MiB", async () => {
    const ctx = await newGuest();
    const jpeg = await ctx.post("/api/files/upload", {
      multipart: {
        file: { buffer: PNG_1X1, mimeType: "image/jpeg", name: "a.jpg" },
      },
    });
    expect(jpeg.status()).toBe(200);
    expect((await jpeg.json()).url).toBeTruthy();

    const big = await ctx.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: png(2 * 1024 * 1024),
          mimeType: "image/png",
          name: "big.png",
        },
      },
    });
    expect(big.status()).toBe(200);
  });

  test("refuses a missing file, a wrong type and a file over 5 MB with 400", async () => {
    const ctx = await newGuest();

    const none = await ctx.post("/api/files/upload", {
      multipart: { other: "x" },
    });
    expect(none.status()).toBe(400);
    expect(await none.json()).toEqual({ error: "No file uploaded" });

    const text = await ctx.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: Buffer.from("hello"),
          mimeType: "text/plain",
          name: "a.txt",
        },
      },
    });
    expect(text.status()).toBe(400);
    expect(await text.json()).toEqual({
      error: "File type should be JPEG or PNG",
    });

    const huge = await ctx.post("/api/files/upload", {
      multipart: {
        file: {
          buffer: png(5 * 1024 * 1024 + 10),
          mimeType: "image/png",
          name: "huge.png",
        },
      },
    });
    expect(huge.status()).toBe(400);
    expect(await huge.json()).toEqual({
      error: "File size should be less than 5MB",
    });
  });
});
