import { Bucket } from "@putnami/storage";

// The uploads of the chat input, in place of Vercel Blob's public store.
export const FilesBucket = Bucket("files", {
  allowedMimeTypes: ["image/jpeg", "image/png"],
  maxFileSize: "5mb",
  public: true,
});
