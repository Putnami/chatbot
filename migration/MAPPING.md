# Mapping, phase A (canary rerun)

One entry per Next.js construct migrated. Kind: mechanical (a script could
do it), guided (a rule with a judgment), rewrite.

## M1: route handler returning the AI SDK UI message stream → `endpoint()` returning the `Response` as is
- Files: `app/(chat)/api/chat/route.ts` (1); proven first in a throwaway
  workspace (`putnami init web --channel canary`, CLI
  `0.7.2-20261218123356-e1086d477`).
- Before:
  ```ts
  export async function POST(request: Request) {
    ...
    return createUIMessageStreamResponse({ stream });
  }
  ```
- After (`src/api/chat/post.ts`, `api({ prefix: '/api' })` in `main.ts`):
  ```ts
  export default endpoint().handle(async (ctx) => {
    const body = await ctx.req.json();
    ...
    return createUIMessageStreamResponse({ stream });
  });
  ```
- Kind: mechanical
- Cost: 6 turns, ~8 min, most of it reading `AI.md`.
- Notes: spike result, 2026-12-18 14:00 UTC: **works**. `@putnami/application`
  documents "An `HttpResponse` or `Response`: sent as is", and it is: the
  answer keeps `Content-Type: text/event-stream`,
  `X-Vercel-Ai-Ui-Message-Stream: v1` and chunked transfer, the framework adds
  its security headers. `useChat` of `@ai-sdk/react`, in a `page()`, posts to
  `/api/chat` and renders the mock model's answer word by word (checked in
  Chromium). No CSRF token was needed on the endpoint (CSRF applies to
  `action()`). The 0.7.1 run needed a workaround here; with canary none.
