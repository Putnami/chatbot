# Mapping, Next.js to Putnami TypeScript

One entry per Next.js construct migrated, the main input of the migration
tooling of phase B.

## M1: Route handler returning the AI SDK UI message stream → `endpoint()` returning an `HttpResponse` over the stream
- Files: `app/(chat)/api/chat/route.ts` (1; the same shape in
  `app/(chat)/api/chat/[id]/stream/route.ts`)
- Before:
  ```ts
  export async function POST(request: Request) {
    const stream = createUIMessageStream({ execute: ... });
    return createUIMessageStreamResponse({ stream });
  }
  ```
- After:
  ```ts
  // src/api/chat/post.ts, mounted by api({ prefix: '/api' })
  export default endpoint().handle(async (ctx) => {
    const body = await ctx.req.json();
    const stream = createUIMessageStream({ execute: ... });
    return toHttpResponse(createUIMessageStreamResponse({ stream }));
  });
  // toHttpResponse: new HttpResponse(res.body, { status, statusText, headers })
  ```
- Kind: mechanical (wrap every returned `Response` in `toHttpResponse`)
- Cost: spike, ~8 turns, 12 minutes, including learning the framework.
- Notes: spike result, 22:36 UTC: **works**. In a throwaway workspace
  (`putnami init web`), an endpoint served the stream of `streamText` on the
  mock model; `curl` read `text/event-stream` frames chunk by chunk with
  `x-vercel-ai-ui-message-stream: v1` kept, and `useChat` of `@ai-sdk/react`
  in a Putnami `page()` rendered the partial texts (`Hello! How can `,
  `Hello! How can I help `, ...) then `status=ready`. Trap: returning the
  `Response` itself is not a type error and answers `{}` (F2). The framework's
  own `Stream()` (SSE) needs `Accept: text/event-stream` and `ctx.send()`; it
  is not the AI SDK protocol, so the raw stream is the right mapping.
