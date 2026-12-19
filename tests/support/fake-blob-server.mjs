// A minimal stand-in for the Vercel Blob API, used only to run the
// characterization suite against the original Next.js app without a
// Vercel token. It accepts `put` uploads and serves the stored bytes back.
//
// Usage: node tests/support/fake-blob-server.mjs [port]
// Then run the app with VERCEL_BLOB_API_URL=http://localhost:<port> and
// BLOB_READ_WRITE_TOKEN=vercel_blob_rw_fakestore_fakesecret.
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 4010);
const store = new Map();
const typesByExtension = {
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
};
const guessContentType = (pathname) =>
  typesByExtension[pathname.split(".").pop()?.toLowerCase() ?? ""] ??
  "application/octet-stream";

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${port}`);
  const pathname = decodeURIComponent(url.pathname.slice(1));

  if (req.method === "PUT") {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const contentType =
        req.headers["x-content-type"] ?? guessContentType(pathname);
      store.set(pathname, { body: Buffer.concat(chunks), contentType });
      const blobUrl = `http://localhost:${port}/${pathname}`;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          contentDisposition: `inline; filename="${pathname}"`,
          contentType,
          downloadUrl: `${blobUrl}?download=1`,
          pathname,
          url: blobUrl,
        })
      );
    });
    return;
  }

  const entry = store.get(pathname);
  if (req.method === "GET" && entry) {
    res.writeHead(200, { "content-type": entry.contentType });
    res.end(entry.body);
    return;
  }

  res.writeHead(404);
  res.end();
}).listen(port);
