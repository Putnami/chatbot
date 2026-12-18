// Serves a route handler written against the Fetch API, as Next.js route
// handlers are (`(request: Request) => Response`), from a Putnami endpoint.
import { endpoint, HttpResponse } from "@putnami/application";

/** A Fetch API `Response` as a Putnami `HttpResponse`, its body streamed. */
export function toHttpResponse(res: Response): HttpResponse {
  const headers: [string, string][] = [];
  res.headers.forEach((value, key) => {
    headers.push([key, value]);
  });
  return new HttpResponse(res.body ?? undefined, {
    headers,
    status: res.status,
    statusText: res.statusText,
  });
}

export type FetchHandler = (request: Request) => Response | Promise<Response>;

export function fetchHandler(
  handler: FetchHandler,
  options: { maxBodySize?: number } = {}
) {
  const builder = options.maxBodySize
    ? endpoint().maxBodySize(options.maxBodySize)
    : endpoint();
  return builder.handle(async (ctx) =>
    toHttpResponse(await handler(ctx.req as unknown as Request))
  );
}
