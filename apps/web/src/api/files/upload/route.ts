import { endpoint } from "@putnami/application";
import { storage } from "@putnami/storage";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { FilesBucket } from "@/lib/storage/files";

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
      // Vercel Blob suffixed names at random: a uuid prefix keeps keys apart.
      const pathname = `${crypto.randomUUID()}/${safeName}`;
      const files = await storage(FilesBucket.bucketName);
      await files.put(pathname, Buffer.from(fileBuffer), {
        contentType: file.type,
      });
      const url = new URL(files.url(pathname), request.url).toString();

      return Response.json({
        contentDisposition: `attachment; filename="${safeName}"`,
        contentType: file.type,
        downloadUrl: url,
        pathname,
        url,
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

// The route validates files up to 5 MB itself: allow the multipart body
// above the default 1 MiB limit.
export const POST = endpoint()
  .maxBodySize(10 * 1024 * 1024)
  .handle((ctx) => handlePOST(ctx.req));
