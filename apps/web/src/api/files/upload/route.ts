import { endpoint } from "@putnami/application";
import { toHttpResponse } from "@/lib/http-response";
import { randomUUID } from "node:crypto";
import { Bucket, storage } from "@putnami/storage";
import { z } from "zod";

import { auth } from "@/lib/auth";

// @vercel/blob replaced by a public bucket of @putnami/storage, served under
// /api/files/blob/. The size and type checks stay in the handler below.
Bucket("files", { public: true });

const FileSchema = z.object({
  file: z
    .instanceof(Blob)
    .refine((file) => file.size <= 5 * 1024 * 1024, {
      message: "File size should be less than 5MB",
    })
    .refine((file) => ["image/jpeg", "image/png"].includes(file.type), {
      message: "File type should be JPEG or PNG",
    }),
});

async function handlePOST(request: Request) {
  const session = await auth();

  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (request.body === null) {
    return new Response("Request body is empty", { status: 400 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as Blob;

    if (!file) {
      return Response.json({ error: "No file uploaded" }, { status: 400 });
    }

    const validatedFile = FileSchema.safeParse({ file });

    if (!validatedFile.success) {
      const errorMessage = validatedFile.error.issues
        .map((error) => error.message)
        .join(", ");

      return Response.json({ error: errorMessage }, { status: 400 });
    }

    const filename = (formData.get("file") as File).name;
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const fileBuffer = await file.arrayBuffer();

    try {
      const files = await storage("files");
      const pathname = `${randomUUID()}/${safeName}`;
      await files.put(pathname, Buffer.from(fileBuffer), {
        contentType: file.type,
      });
      const data = {
        contentType: file.type,
        pathname,
        // Absolute, as Vercel Blob answered: the chat API validates it as a URL.
        url: new URL(`/api/files/blob/${pathname}`, request.url).toString(),
      };

      return Response.json(data);
    } catch {
      return Response.json({ error: "Upload failed" }, { status: 500 });
    }
  } catch {
    return Response.json(
      { error: "Failed to process request" },
      { status: 500 }
    );
  }
}

// Above the 1 MiB default, so the handler's own 5 MB check answers.
export const POST = endpoint()
  .maxBodySize(10 * 1024 * 1024)
  .handle(async (ctx) => toHttpResponse(await handlePOST(ctx.req)));
