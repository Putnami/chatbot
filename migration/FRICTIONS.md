# Frictions, phase A

Frictions met while migrating the chatbot from Next.js to Putnami TypeScript,
written when they happened.

## F1: No guide for migrating from Next.js
- When: 22:35 UTC (turn ~5)
- Category: doc
- What happened: `@putnami/web/doc/migration-guide.md` is a guide from React
  v1 to v2 of `@putnami/web` itself; no page under `doc/` of the installed
  packages names Next.js (`grep -ri next.js */doc` finds nothing). The mapping
  from App Router constructs (`route.ts`, `'use server'`, `middleware`,
  `next/navigation`) had to be inferred from the API reference.
- Cost: ~2 turns, 5 minutes reading.
- Workaround: read `AI.md` of `@putnami/web` and `@putnami/application`, then
  `endpoint-builder.md`, `raw-http-streams.md` and `http-server.md`.
- Suggested fix: a "Coming from Next.js" page: route handlers → `endpoint()`,
  server actions → `action()` or endpoints, middleware → `http()` middleware,
  `next/navigation` → `@putnami/web` hooks, `Response` returning → `HttpResponse`.

## F2: An endpoint that returns a Fetch `Response` answers `{}` silently
- When: 22:36 UTC (turn ~10)
- Category: error-message
- What happened: `endpoint().handle(() => createUIMessageStreamResponse(...))`
  answered `200 application/json` with body `{}`. The native `Response` is
  taken for a plain object and JSON-serialized, with no warning in the dev log
  and no type error (`.handle()` accepts any return type).
- Cost: ~2 turns, 4 minutes.
- Workaround: a 6-line adapter `toHttpResponse(res: Response): HttpResponse`
  that passes the body stream, the status and the headers to `new HttpResponse`.
- Suggested fix: accept a Fetch `Response` as a return value of a handler
  (every library that speaks Web standards returns one: the AI SDK, auth
  libraries, proxies), or at least refuse it with a typed error / a dev warning.

## F3: The workspace tsconfig is stricter than the migrated code
- When: 22:36 UTC (turn ~9)
- Category: convention
- What happened: `putnami build` (`build~types`) failed on code copied from the
  Next.js app: `error: Property 'weather' comes from an index signature, so it
  must be accessed with ['weather']` (`noPropertyAccessFromIndexSignature`,
  and `noImplicitReturns`, in the root `tsconfig.json` the template writes).
- Cost: 1 turn, 2 minutes in the spike; it will apply to every moved file.
- Workaround: in the spike, bracket access. For the migration, see the
  decision logged when moving the code.
- Suggested fix: say in the template's `AGENTS.md` which strict flags beyond
  `strict` the root tsconfig sets, so a migrated codebase can relax them in its
  own project `tsconfig.json`.

## F4: The Next.js dev server hangs after being killed mid-run
- When: 22:58 UTC (turn ~40)
- Category: environment
- What happened: after a Playwright run was stopped, `next dev --turbo`
  restarted but hung forever on `○ Compiling /api/auth/guest ...`, with no
  CPU used; every request timed out after 240 s. The cause was the Turbopack
  file-system cache (`experimental.turbopackFileSystemCacheForDev`) left
  inconsistent by the kill. Not a Putnami friction, but a cost of the
  characterization phase.
- Cost: ~6 turns, 15 minutes.
- Workaround: `rm -rf .next` before restarting the dev server.
- Suggested fix: none for Putnami; for the replay (phase C), start the
  characterization run from a clean `.next`.

## F5: The mock models answer an error for every model of the selector
- When: 23:07 UTC (turn ~50)
- Category: environment
- What happened: under `PLAYWRIGHT=True`, `getLanguageModel(modelId)` asks
  the mock provider for the gateway id (`moonshotai/kimi-k2.5`), which it does
  not know (`chat-model` and `title-model` only): every chat stream was
  `data-waiting-status`, then `{"type":"error","errorText":"Oops, an error occurred!"}`.
  The existing E2E suite passes anyway, because it only checks that the
  assistant message has some text, and the error is text.
- Cost: ~2 turns, 5 minutes.
- Workaround: before the oracle, `lib/ai/providers.ts` maps every chat model
  id to the mock chat model under test (6 lines). It is an app fix, not a
  migration change; logged in `MAPPING.md` (notes).
- Suggested fix: none for Putnami.
