// A local stand-in for the Vercel Blob API, so the Next.js baseline can run the
// upload tests without a cloud token. It stores files in memory and serves
// them back. The migrated app does not use it; it is harmless there.
import { createServer } from "node:http";

const port = Number(process.env.FAKE_BLOB_PORT ?? 3999);
const files = new Map();
const types = {
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
};

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${port}`);
  const pathname = decodeURIComponent(url.pathname.slice(1));
  if (url.pathname === "/ping") {
    res.end("pong");
    return;
  }
  if (req.method === "PUT") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const ext = pathname.split(".").pop()?.toLowerCase() ?? "";
      const contentType = types[ext] ?? "application/octet-stream";
      files.set(pathname, { body: Buffer.concat(chunks), contentType });
      const fileUrl = `http://localhost:${port}/${encodeURIComponent(pathname)}`;
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          contentDisposition: `inline; filename="${pathname}"`,
          contentType,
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
    res.setHeader("content-type", file.contentType);
    res.end(file.body);
    return;
  }
  res.statusCode = 404;
  res.end("not found");
}).listen(port);
