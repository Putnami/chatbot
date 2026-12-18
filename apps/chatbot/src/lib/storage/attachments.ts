// The bucket of chat attachments, in place of Vercel Blob. Its objects are
// public, as the blobs were, through GET /api/files/<key>.
import { Bucket, storage } from "@putnami/storage";

export const AttachmentsBucket = Bucket("attachments", {
  allowedMimeTypes: ["image/jpeg", "image/png"],
  maxFileSize: "5mb",
  public: false,
});

/** Stores a file; answers what `put()` of @vercel/blob answered. */
export async function putAttachment(
  pathname: string,
  data: ArrayBuffer,
  contentType: string,
  origin: string
) {
  const attachments = await storage("attachments");
  // One path segment, for the route parameter of GET /api/files/:key.
  const key = `${crypto.randomUUID()}-${pathname}`;
  await attachments.put(key, Buffer.from(data), { contentType });
  // The file backend's url() answers a path on disk: the URL is the app's
  // own route, GET /api/files/<key> (src/api/files/[key]/get.ts).
  const publicPath = `/api/files/${encodeURIComponent(key)}`;
  const url = new URL(publicPath, origin).toString();
  return {
    contentDisposition: `inline; filename="${pathname}"`,
    contentType,
    downloadUrl: `${url}?download=1`,
    pathname,
    url,
  };
}

export async function getAttachment(key: string) {
  const attachments = await storage("attachments");
  const object = await attachments.get(key);
  if (!object) {
    return null;
  }
  return {
    body: object.body,
    contentType: object.contentType ?? "application/octet-stream",
  };
}
