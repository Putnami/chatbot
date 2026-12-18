import { endpoint } from "@putnami/application";

type Handler = (request: Request) => Response | Promise<Response>;

/**
 * Mounts a Next.js-style route handler (`(request: Request) => Response`) as a
 * Putnami endpoint: the endpoint hands it the native request and sends the
 * `Response` it returns as is.
 */
export function route(handler: Handler, options?: { maxBodySize?: number }) {
  const base = endpoint();
  const withLimit = options?.maxBodySize
    ? base.maxBodySize(options.maxBodySize)
    : base;
  return withLimit.handle((ctx) => handler(ctx.req));
}
