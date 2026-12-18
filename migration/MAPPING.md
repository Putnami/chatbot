# Mapping, Next.js to Putnami (canary run 2)

## M1: AI SDK UI message stream from a route handler → `endpoint()` returning the `Response`
- Files: `app/(chat)/api/chat/route.ts` (1)
- Before: `export async function POST(request: Request) { ...; return createUIMessageStreamResponse({ stream }); }`
- After: `export default endpoint().handle(async (ctx) => { const body = await ctx.req.json(); ...; return createUIMessageStreamResponse({ stream }); });` in `src/api/chat/post.ts`, with `api({ prefix: '/api' })` in `main.ts`.
- Kind: mechanical
- Cost: spike, 6 turns, ~2 minutes (16:38 to 16:40 UTC), in a throwaway workspace from `putnami init web --channel canary`.
- Notes: **Spike result, 16:40 UTC: works with no workaround.** A Putnami endpoint that returns a web `Response` sends it as is: `Content-Type: text/event-stream`, `x-vercel-ai-ui-message-stream: v1`, chunked, events arrive one by one (checked with `curl -N`). A Putnami page using `useChat` from `@ai-sdk/react` posts to `/api/chat` and renders the mock model's reply (checked in Chromium: status goes back to `ready`, the text is complete). The framework adds its security headers (CSP, `X-Frame-Options`...) to the stream response; they do not disturb the SSE. No CSRF token is needed on an `endpoint()` POST from `fetch`. `putnami serve` ignores `PORT`: it proxies `http://<project>.localhost:3000/` to a random port; the production executable takes `PORT`.

## Pre-migration changes (made on Next.js, before the oracle)

These are not Next.js constructs; they make the oracle meaningful and stay
through the migration.

- `lib/ai/providers.ts`: in tests, `getLanguageModel(id)` asked the mock
  provider for the real model id (`moonshotai/kimi-k2.5`), which it does not
  know, so every chat answered `{"type":"error","errorText":"Oops, an error occurred!"}`.
  The existing suite passed anyway (it only checks that an assistant bubble has
  text). Every id now maps to the mock `chat-model`.
- `next.config.ts`: `images.unoptimized` when `PLAYWRIGHT` is set. The upload
  tests store files on a local stand-in for Vercel Blob
  (`tests/support/fake-blob-server.mjs`), a host `next/image` refuses, which
  crashes the page ("This page couldn't load").
- `playwright.config.ts`: `PW_CHROMIUM_PATH`, `E2E_SERVER_COMMAND`, the
  fake blob server as a second web server, a `line` reporter on CI.

What the oracle found on Next.js, pinned as is:
- The auth pages have no `<Toaster>` (it lives in the `(chat)` layout), so
  "Invalid credentials!" and "Account already exists!" are never visible; the
  visible outcome is staying on the page.
- The chat header (and its visibility selector) only renders when the
  sidebar is open, which the `sidebar_state=true` cookie decides server-side.
- `/api/history?starting_after=<id>` lists chats newer than `<id>`,
  `ending_before=<id>` older ones.
- No toast on register success survives the redirect to `/`.

