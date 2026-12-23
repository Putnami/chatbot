import { Bucket } from "@putnami/storage";

// The public bucket that holds uploaded attachments, in place of Vercel Blob.
export const FilesBucket = Bucket("files", { public: true });
