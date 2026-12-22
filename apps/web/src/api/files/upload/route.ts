import { endpoint } from "@putnami/application";
import { storage } from "@putnami/storage";
import { z } from "zod";

import { auth } from "@/lib/auth";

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

export async function handlePOST(request: Request) {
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
      await files.put(safeName, Buffer.from(fileBuffer), {
        contentType: file.type,
      });

      // The answer shape the client read from Vercel Blob's put().
      return Response.json({
        contentType: file.type,
        pathname: safeName,
        url: files.url(safeName),
      });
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

// Above the default 1 MiB, so the handler's own 5 MB check answers.
export const POST = endpoint()
  .maxBodySize(6 * 1024 * 1024)
  .handle((ctx) => handlePOST(ctx.req));
