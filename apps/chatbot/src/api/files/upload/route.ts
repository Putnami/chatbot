import { z } from "zod";
import { auth } from "@/lib/auth/server";
import { route } from "@/lib/next-compat/route";
import { uploadsBucket } from "@/lib/storage";
import { generateUUID } from "@/lib/utils";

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

async function postHandler(request: Request) {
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
      // Was `put` of @vercel/blob: a public bucket of @putnami/storage.
      const pathname = `${generateUUID()}/${safeName}`;
      const bucket = await uploadsBucket();
      await bucket.put(pathname, Buffer.from(fileBuffer), {
        contentType: file.type,
      });
      const url = new URL(bucket.url(pathname), request.url).toString();

      return Response.json({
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

// Files up to 5 MB reach the handler, which answers its own 400 above it.
export const POST = route(postHandler, { maxBodySize: 10 * 1024 * 1024 });
