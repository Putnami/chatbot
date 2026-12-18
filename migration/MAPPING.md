# Mapping, Next.js to Putnami (canary run 2)

## M1: AI SDK UI message stream from a route handler → `endpoint()` returning the `Response`
- Files: `app/(chat)/api/chat/route.ts` (1)
- Before: `export async function POST(request: Request) { ...; return createUIMessageStreamResponse({ stream }); }`
- After: `export default endpoint().handle(async (ctx) => { const body = await ctx.req.json(); ...; return createUIMessageStreamResponse({ stream }); });` in `src/api/chat/post.ts`, with `api({ prefix: '/api' })` in `main.ts`.
- Kind: mechanical
- Cost: spike, 6 turns, ~6 minutes (16:47 to 16:53 UTC), in a throwaway workspace from `putnami init web --channel canary`.
- Notes: **Spike result, 16:53 UTC: works with no workaround.** A Putnami endpoint that returns a web `Response` sends it as is: `Content-Type: text/event-stream`, `x-vercel-ai-ui-message-stream: v1`, chunked, events arrive one by one (checked with `curl -N`). A Putnami page using `useChat` from `@ai-sdk/react` posts to `/api/chat` and renders the mock model's reply (checked in Chromium: status goes back to `ready`, the text is complete). The framework adds its security headers (CSP, `X-Frame-Options`...) to the stream response; they do not disturb the SSE. No CSRF token is needed on an `endpoint()` POST from `fetch`. `putnami serve` ignores `PORT`: it proxies `http://<project>.localhost:3000/` to a random port; the production executable takes `PORT`.

