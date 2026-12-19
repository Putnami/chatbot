import { endpoint, HttpResponse } from "@putnami/application";
import { storage } from "@putnami/storage";

// Putnami gap: in this release the public GET /_storage/{bucket}/{key} route
// reads the bucket from the wrong path segment and never finds the object, so
// uploads are served from here.
export const GET = endpoint().handle(async (ctx) => {
  const { id, name } = ctx.params as { id: string; name: string };
  const files = await storage("files");
  const object = await files.get(`${id}/${name}`);
  if (!object) {
    return new HttpResponse("Not found", { status: 404 });
  }
  return new HttpResponse(object.body, {
    headers: {
      "cache-control": "public, max-age=31536000, immutable",
      "content-type": object.contentType ?? "application/octet-stream",
    },
  });
});
