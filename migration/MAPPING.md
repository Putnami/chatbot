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

## Notes on the oracle (before any migration change)

Changes made to the Next.js app and its test setup before the "oracle"
commit, so that the oracle runs green on it locally:

- `lib/ai/providers.ts`: under test, every chat model id resolves to the mock
  chat model (F5). Without it, every chat answer was an error.
- `next.config.ts`: `images.remotePatterns` admits the host of
  `VERCEL_BLOB_API_URL` when set, so that `next/image` shows a file served by
  the local stand-in for Vercel Blob.
- `playwright.config.ts`: `PLAYWRIGHT_CHROMIUM_PATH` picks the browser,
  `E2E_SERVER_COMMAND` picks the server command (default `pnpm dev`), and a
  second web server, `tests/support/fake-blob-server.mjs`, stands in for the
  Vercel Blob API (`VERCEL_BLOB_API_URL`) so that uploads work without a
  Vercel account. The migrated app ignores both variables.
- The characterization tests (`tests/e2e/contract-*.test.ts`) know nothing of
  Next.js: they reach the app through HTTP and the browser only, read the
  database only to insert suggestions (no route creates them without a
  tool-calling model), and do not depend on cookie names or redirect status
  codes (any 3xx is a redirect; the target's path and query are compared).
- The auth pages (`/login`, `/register`) mount no `Toaster` in the Next.js
  app: their toasts ("Invalid credentials!", "Account created!") are never
  shown. The tests pin what a user sees instead: the URL stays, the session
  stays a guest's.
- Oracle green on Next.js at 23:15 UTC: 71 passed (23 of the existing suite,
  48 characterization tests), in 2.3 minutes, with
  `PLAYWRIGHT=True PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm exec playwright test`
  against `pnpm dev` and a local PostgreSQL 16 (`POSTGRES_URL` in `.env.local`).
  No Redis: the app runs without it (resumable streams and the IP rate limit
  are off), and no test needs it.
- One fix after the first oracle commit, before any migration change: the
  sidebar deletion test read `/api/history` right after the optimistic
  "Chat deleted" toast, a race; it now polls. The oracle is the commit
  "migration: oracle, fix a race in the sidebar deletion test".
