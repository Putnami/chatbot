// A local stand-in for the Vercel Blob API, used only to run the oracle
// against the Next.js app (VERCEL_BLOB_API_URL=http://localhost:3999).
// PUT /<pathname> stores the body, GET /<pathname> serves it back.
import { createServer } from "node:http";

const files = new Map();
const port = Number(process.env.BLOB_MOCK_PORT ?? 3999);

createServer((req, res) => {
  const pathname = decodeURIComponent(
    new URL(req.url, "http://x").pathname.slice(1)
  );
  if (req.method === "PUT") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const contentType =
        req.headers["x-content-type"] ??
        (pathname.endsWith(".png")
          ? "image/png"
          : pathname.endsWith(".jpg")
            ? "image/jpeg"
            : "application/octet-stream");
      files.set(pathname, { body: Buffer.concat(chunks), contentType });
      const url = `http://localhost:${port}/${pathname}`;
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          contentDisposition: `inline; filename="${pathname}"`,
          contentType,
          downloadUrl: `${url}?download=1`,
          pathname,
          url,
        })
      );
    });
    return;
  }
  const file = files.get(pathname);
  if (!file) {
    res.statusCode = 404;
    res.end();
    return;
  }
  res.setHeader("content-type", file.contentType);
  res.setHeader("access-control-allow-origin", "*");
  res.end(file.body);
}).listen(port, () => console.log(`vercel blob mock on ${port}`));
