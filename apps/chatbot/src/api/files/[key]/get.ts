import { endpoint, HttpResponse } from "@putnami/application";
import { getAttachment } from "@/lib/storage/attachments";

/**
 * Serves an attachment, public as Vercel Blob URLs were. storageServer()
 * also serves the bucket at /_storage/attachments/<key>, but the React plugin
 * answers that path with its not-found page when the request accepts any type.
 */
export default endpoint()
  .params({ key: String })
  .handle(async (ctx) => {
    const object = await getAttachment(ctx.params.key);
    if (!object) {
      return new HttpResponse("Not found", { status: 404 });
    }
    return new HttpResponse(object.body, {
      headers: {
        "cache-control": "public, max-age=31536000, immutable",
        "content-type": object.contentType,
      },
    });
  });
