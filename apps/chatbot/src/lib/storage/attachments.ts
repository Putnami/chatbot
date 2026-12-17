// The bucket of chat attachments, in place of Vercel Blob: public, as the
// blobs were, served by storageServer() at /_storage/attachments/<key>.
import { Bucket, storage } from "@putnami/storage";

export const AttachmentsBucket = Bucket("attachments", {
  allowedMimeTypes: ["image/jpeg", "image/png"],
  maxFileSize: "5mb",
  public: true,
});

/** Stores a file; answers what `put()` of @vercel/blob answered. */
export async function putAttachment(
  pathname: string,
  data: ArrayBuffer,
  contentType: string,
  origin: string
) {
  const attachments = await storage("attachments");
  const key = `${crypto.randomUUID()}/${pathname}`;
  await attachments.put(key, Buffer.from(data), { contentType });
  const url = new URL(attachments.url(key), origin).toString();
  return {
    contentDisposition: `inline; filename="${pathname}"`,
    contentType,
    downloadUrl: `${url}?download=1`,
    pathname,
    url,
  };
}
