import { Bucket, storage } from "@putnami/storage";

// Uploaded chat attachments (was Vercel Blob with `access: "public"`).
export const UploadsBucket = Bucket("uploads", {
  allowedMimeTypes: ["image/jpeg", "image/png"],
  maxFileSize: "6mb",
  public: true,
});

export function uploadsBucket() {
  return storage("uploads");
}
