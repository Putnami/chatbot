import { startFakeBlobStore } from "./support/fake-blob-store";

export default async function globalSetup() {
  const server = await startFakeBlobStore();
  return () => new Promise<void>((resolve) => server.close(() => resolve()));
}
