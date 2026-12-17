// A stand-in for the Vercel Blob API, so that the Next.js app can upload files
// without a Vercel account: `put()` of @vercel/blob sends `PUT /<pathname>` to
// VERCEL_BLOB_API_URL, and this server stores the bytes in memory and serves
// them back at the URL it answers. Only the Next.js run uses it.
import { createServer } from "node:http";

const port = Number(process.env.FAKE_BLOB_PORT ?? 3999);
const files = new Map();
const types = { jpeg: "image/jpeg", jpg: "image/jpeg", png: "image/png" };

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${port}`);
  if (url.pathname === "/ping") {
    res.end("pong");
    return;
  }
  if (req.method === "PUT") {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const pathname = decodeURIComponent(url.pathname.slice(1));
      const ext = pathname.split(".").pop()?.toLowerCase() ?? "";
      const contentType = types[ext] ?? "application/octet-stream";
      files.set(pathname, { body: Buffer.concat(chunks), contentType });
      const fileUrl = `http://localhost:${port}/files/${encodeURIComponent(pathname)}`;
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
  if (req.method === "GET" && url.pathname.startsWith("/files/")) {
    const file = files.get(decodeURIComponent(url.pathname.slice(7)));
    if (!file) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader("content-type", file.contentType);
    res.end(file.body);
    return;
  }
  res.statusCode = 404;
  res.end();
}).listen(port);
