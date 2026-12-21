import { Bucket } from "@putnami/storage";

// Replaces Vercel Blob: a public bucket, served under /_storage/files/.
export const FilesBucket = Bucket("files", {
  allowedMimeTypes: ["image/jpeg", "image/png"],
  maxFileSize: "5mb",
  public: true,
});
