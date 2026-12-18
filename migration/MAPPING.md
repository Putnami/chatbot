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

## Oracle (characterization tests), before any migration change

Not a mapping entry; recorded here because phase B reuses it.

- The existing suite (`tests/e2e`, 23 tests) ran green on Next.js once
  Playwright was pointed at the pre-installed Chromium
  (`PLAYWRIGHT_CHROMIUM_PATH`; the project pins `@playwright/test` 1.61,
  whose own browser build is not installed).
- 47 characterization tests added, 70 in all, green on Next.js at
  2026-12-18 14:31 UTC: `session.test.ts` (guest session, middleware
  redirects), `auth-flow.test.ts` (register, sign in, sign out),
  `api-contract.test.ts` (status, body shape and ownership rules of every
  API route, upload), `stream-protocol.test.ts` (the UI message stream),
  `ui-flows.test.ts` (reload, sidebar navigation, vote, visibility, edit,
  delete, attachment, model cookie). Helpers in `tests/oracle.ts`.
- `playwright.config.ts` starts whatever `ORACLE_SERVER_COMMAND` names
  (`pnpm dev` by default), so the tests themselves do not change after the
  migration.
- Changes made to the Next.js app before the oracle, both for the test
  environment only:
  - `lib/ai/providers.ts`: under test, every chat model id now maps to the
    mock chat model. Before, `myProvider.languageModel("moonshotai/kimi-k2.5")`
    threw `NoSuchModelError` and every chat answered
    `{"type":"error","errorText":"Oops, an error occurred!"}`; the existing
    suite passed anyway because it only checks that some text appears.
  - `next.config.ts`: `images.remotePatterns` allows the host of
    `VERCEL_BLOB_API_URL`, the local Vercel Blob stand-in
    (`migration/oracle/vercel-blob-mock.mjs`) that the Next.js run of the
    upload tests uses.
- Facts the oracle found: the auth pages render no toaster, so a failed
  sign-in or sign-up shows no message (the tests pin "stays a guest"
  instead); the sidebar starts collapsed to icons, and the visibility
  selector only renders when it is expanded.
- `tests/e2e/model-selector.test.ts › can select a different model` is flaky
  on Next.js (2 failures in 4 full runs: the option re-renders while it is clicked).
