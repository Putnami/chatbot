import { createServer, type Server } from "node:http";

// A local stand-in for the blob store the Next.js app uploads to, so the
// upload contract runs without an account. The app under test reaches it
// through VERCEL_BLOB_API_URL; an app with its own storage ignores it.

export const FAKE_BLOB_PORT = Number(process.env.FAKE_BLOB_PORT || 3999);

const types: Record<string, string> = {
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
};

export function startFakeBlobStore(): Promise<Server> {
  const files = new Map<string, { body: Buffer; type: string }>();
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${FAKE_BLOB_PORT}`);
    const pathname = decodeURIComponent(url.pathname.slice(1));
    if (req.method === "PUT") {
      const chunks: Buffer[] = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        const extension = pathname.split(".").pop()?.toLowerCase() ?? "";
        const type = types[extension] ?? "application/octet-stream";
        files.set(pathname, { body: Buffer.concat(chunks), type });
        const fileUrl = `http://localhost:${FAKE_BLOB_PORT}/${encodeURIComponent(pathname)}`;
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            contentDisposition: `inline; filename="${pathname}"`,
            contentType: type,
            downloadUrl: `${fileUrl}?download=1`,
            pathname,
            url: fileUrl,
          })
        );
      });
      return;
    }
    const file = files.get(pathname);
    if (req.method === "GET" && file) {
      res.setHeader("content-type", file.type);
      res.end(file.body);
      return;
    }
    res.statusCode = 404;
    res.end();
  });
  return new Promise((resolve) => {
    server.listen(FAKE_BLOB_PORT, () => resolve(server));
  });
}
