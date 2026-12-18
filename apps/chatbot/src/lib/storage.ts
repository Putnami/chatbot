import { Bucket } from "@putnami/storage";

// Replaces Vercel Blob: uploaded chat attachments, served at /_storage/files/<key>.
export const FilesBucket = Bucket("files", {
  allowedMimeTypes: ["image/jpeg", "image/png"],
  maxFileSize: "5mb",
  public: true,
});
