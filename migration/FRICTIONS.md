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
