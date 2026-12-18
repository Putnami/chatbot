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

## F6: `putnami init` in an existing repository fails on its first sync
- When: 23:26 UTC (turn ~95)
- Category: error-message
- What happened: `putnami init --extension typescript` at the root of the
  Next.js repository wrote the workspace files, then failed:
  `workspace-sync received no resolved project selection; refusing to rewrite package workspaces from an unknown membership (the task must run with activation: workspace-once)`,
  and `Try: putnami projects sync` failed the same way. The message names an
  internal task property; the actual state (no project yet: the root
  `package.json` is not a project) is not said.
- Cost: ~2 turns, 3 minutes.
- Workaround: ignore it; `putnami projects create chatbot --template typescript-web --path apps/chatbot`
  then worked, and the sync with it.
- Suggested fix: when the workspace has no project, say so and name
  `putnami projects create`; never surface `activation: workspace-once`.

## F7: Route group layouts overwrite the root layout
- When: 23:40 UTC (turn ~150)
- Category: missing-feature
- What happened: with `src/app/layout.tsx`, `src/app/(auth)/layout.tsx` and
  `src/app/(chat)/layout.tsx`, every page rendered the `(chat)` layout without
  the root one (`Error: \`Tooltip\` must be used within \`TooltipProvider\``,
  the provider being in the root layout), `/login` included. The generated
  `.react-application.gen.tsx` registers the three with
  `.reactLayout('/', ...)`, and `ensureLayoutRoute('/')` returns one route
  whose element each call overwrites: the last group wins. The docs
  (`file-based-routing.md`, "Route Groups") list "Sharing layouts within a
  group" as a use.
- Cost: ~5 turns, 10 minutes.
- Workaround: the group layouts became plain components
  (`components/shells/auth-layout.tsx`, `chat-layout.tsx`); the root layout
  picks one by path name.
- Suggested fix: key layout routes by file path, not URL path, so that two
  groups under one URL prefix keep their own layout; until then, fail the
  build when two layouts map to one path.

## F8: The build's type step ignores the project tsconfig
- When: 23:32 UTC (turn ~120)
- Category: tooling
- What happened: `tsc --noEmit -p apps/chatbot` passed, `putnami build`
  (`build~types`) failed. The step emits declarations in-process for an
  `application` project (`--types` defaults to false, yet the step runs), so
  TS2742 errors appeared ("The inferred type of 'createDocument' cannot be
  named without a reference to '.bun/@ai-sdk+provider-utils@5.0.5+.../node_modules/@ai-sdk/provider-utils'"),
  and it ignored the project's `"declaration": false` and `"lib": [... "dom.iterable"]`
  (errors on `[...fileList]`). It also reports only the first error of a file,
  so each fix revealed the next one: four build rounds for four spreads.
- Cost: ~12 turns, 20 minutes.
- Workaround: `@ai-sdk/provider-utils` became a direct dependency (so TS can
  name the types), `Array.from()` in four places, `DOM.Iterable` added to the
  root `tsconfig.json`, and `tsc --noEmit --lib esnext,dom` to list every
  error at once.
- Suggested fix: type-check an application with `--noEmit` and the project's
  tsconfig as is; report every diagnostic; say which tsconfig the step reads.

## F9: Dependency versions drift when the pnpm lockfile is dropped
- When: 23:33 UTC (turn ~125)
- Category: tooling
- What happened: the workspace installs with Bun (`packageManager: bun`);
  the `pnpm-lock.yaml` of the Next.js app is not read, so `^` ranges resolved
  to newer versions (`@ai-sdk/provider` 4.0.43 next to the 4.0.2 that `ai`
  7.0.15 pins), which broke type identity between the two copies.
- Cost: ~3 turns, 6 minutes.
- Workaround: a script pinned each direct dependency to the version the old
  lockfile resolved (65 packages).
- Suggested fix: `putnami init` in a repository with a `pnpm-lock.yaml`,
  `package-lock.json` or `yarn.lock` could migrate it (`bun pm migrate`) or
  pin the resolved versions, and say it did.

## F10: The session cookie secret must be 64 hex characters
- When: 23:39 UTC (turn ~140)
- Category: convention
- What happened: `session.cookieSecret: ${AUTH_SECRET}` failed at the first
  cookie: `Invalid session cookieSecret for aes-256-gcm: expected a 64-character hex string (32 bytes), received 44 characters`.
  The Next.js app's `AUTH_SECRET` is base64 (`openssl rand -base64 32`). The
  message is clear and names the fix.
- Cost: 1 turn, 2 minutes.
- Workaround: `src/server/env.ts` derives `SESSION_COOKIE_SECRET` as the
  SHA-256 hex of `AUTH_SECRET` when it is not set.
- Suggested fix: accept any secret of enough entropy and derive the key (HKDF),
  as Auth.js does.

## F11: Client code has no `process`
- When: 23:42 UTC (turn ~160)
- Category: doc
- What happened: the page did not hydrate:
  `[putnami:hydration] uncaught {message: process is not defined ...}`. Client
  modules read `process.env.NODE_ENV` and `process.env.PLAYWRIGHT`, which
  Next.js inlines. The docs (`advanced-patterns.md`, "Environment Variables")
  show `process.env` in `src/main.ts` only and do not say what the client
  bundle does with it.
- Cost: ~2 turns, 4 minutes.
- Workaround: `src/lib/env.ts` exports `process.env` where `process` exists,
  `{}` elsewhere; the three client-reachable modules read it.
- Suggested fix: say in `styling.md`'s sibling for scripts (or the client
  guide) how client code reads configuration, and define `process.env.NODE_ENV`
  in the client bundle as other bundlers do.

## F12: The page CSP cannot be turned off from `http()`
- When: 23:45 UTC (turn ~170)
- Category: missing-feature
- What happened: the default CSP of pages blocked the app's inline theme
  script (next-themes), Pyodide from jsDelivr, model logos from models.dev
  and KaTeX's data: fonts. `http({ securityHeaders: { contentSecurityPolicy: false } })`
  left the page header unchanged: the React plugin sets its own
  nonce-based policy. `buildCspHeader()` exists but the docs do not say how to
  hand a custom policy to the renderer.
- Cost: ~4 turns, 8 minutes.
- Workaround: the app middleware replaces the header of HTML responses with
  a policy that allows those sources.
- Suggested fix: a `react({ csp })` option taking `CspOptions` (extra sources,
  merged with the nonce), and a note in `document-management.md` on scripts
  that a third-party library injects inline.
- Later (00:05 UTC): `react({ securityHeaders })` exists (named in
  `configuration.md`) but takes a boolean only: `false` drops every security
  header of the pages, `X-Frame-Options` included, and `http()`'s options
  still do not reach them. The middleware rewrite stayed.

## F13: Duplicate package versions froze the streamed answer at its first word
- When: 23:52 UTC (turn ~185)
- Category: tooling
- What happened: in the browser, the assistant message stopped at its first
  word ("Hello!") although the full stream reached the browser and the full
  text was saved (a reload showed it). The Bun install held two versions of
  `streamdown` (2.3.0 for the app, 2.8.3 for the `@streamdown/*` plugins),
  three of `ai`, two of `radix-ui` and some 280 other drifts against the pnpm
  lockfile: `^` ranges of transitive dependencies resolved to the newest
  versions, and the `.bun` store kept the versions of the first, unpinned
  install. Pinning the direct dependencies (F9) was not enough.
- Cost: ~12 turns, 25 minutes (the symptom pointed at the router and the
  React tree first).
- Workaround: root `package.json` `overrides` with every package the pnpm
  lockfile resolved to a single version (709 entries, generated from
  `pnpm-lock.yaml`), then `rm -rf node_modules apps/chatbot/node_modules bun.lock`
  and `putnami install`. One version of each package remained, and the
  stream rendered whole.
- Suggested fix: the same as F9, at the level of the whole tree: when a
  workspace adopts a repository with a lockfile of another package manager,
  carry the resolved versions over (`bun pm migrate` does it for a layout that
  does not move), or warn that every transitive version will be re-resolved.

## F14: The file backend's `url()` answers a path on disk; the React plugin shadows `/_storage/*`
- When: 23:57 UTC (turn ~200)
- Category: missing-feature
- What happened: on a public bucket with the file backend, `client.url(key)`
  returned `/home/user/chatbot/apps/chatbot/.data/storage/attachments/<key>`,
  not the `GET /_storage/{bucket}/{key}` URL the docs describe for public
  objects. With that URL built by hand, `storageServer()` answered it only
  when the request did not accept HTML: with `Accept: */*` (Playwright's
  request context, `curl`) or a browser navigation, the React plugin answered
  its not-found page (404 `text/html`); with `Accept: image/png`, the object.
  `storageServer()` registers `GET /_storage/*` at warmup, and the page
  fallback wins over the wildcard route.
- Cost: ~8 turns, 15 minutes.
- Workaround: an API route `GET /api/files/:key` reads the object from the
  bucket (`storage("attachments").get(key)`) and streams it;
  `storageServer()` is not mounted; the key is one path segment.
- Suggested fix: `url()` of the file backend should answer the
  `/_storage/...` URL that `storageServer()` serves; routes a plugin
  registers should win over the page fallback of the React plugin.

## F15: Pages hydrate after the `load` event
- When: 00:07 UTC (turn ~215)
- Category: missing-feature
- What happened: the existing E2E suite clicks as soon as `page.goto()`
  returns (the `load` event). The router of `@putnami/web` imports the page
  module (`page: () => import(...)` in the generated application) after the
  bootstrap script runs, so hydration ends some 20 ms after `load`: a click in
  that window hit server HTML without handlers (the model selector did not
  open; a file set on the input before hydration was ignored), and the chat
  input's 100 ms autofocus, which Next.js ran before `load`, closed a popover
  the test had just opened. The page chunk is not `modulepreload`ed.
- Cost: ~10 turns, 25 minutes.
- Workaround: the root layout renders the chat shell once hydrated (the
  server sends the skeleton the Next.js app sent first, its Suspense
  fallback), hides the auth pages until hydrated, and takes pointer events
  200 ms after hydration (`src/app/layout.tsx`).
- Suggested fix: preload the matched page's chunk in the HTML and import it
  eagerly for the first render, so that hydration completes before `load` as
  with other SSR frameworks.

## F16: `putnami lint` rewrites the code with its own style, and ignores `biome.jsonc`
- When: 00:27 UTC (turn ~240)
- Category: convention
- What happened: the first `putnami lint,test,build` reformatted 176 files
  (single quotes, tabs) and failed on ~60 rules the app had switched off. The
  `putnami init` of the repository had written a root `biome.json` (the
  workspace preset) next to the app's `biome.jsonc` (ultracite presets, rules
  turned off), and `putnami lint` read the `biome.json` only; `--fix` is on by
  default outside CI. After the `biome.json` was replaced by the app's
  config, `lint --fix` formatted the generated `schema/http-routes.json`,
  which the next `build~generate` regenerated and refused as drift
  ("generated output \"httpRoutes\" ... differs from the bytes present before
  the task ran"), in a loop.
- Cost: ~6 turns, 10 minutes, plus a `git checkout` of the 176 files.
- Workaround: `git checkout -- .`; the app's config renamed to `biome.json`
  (it has no comments), its `files.includes` exclusions re-rooted under
  `apps/chatbot/src/`, `css.parser.tailwindDirectives` on, and
  `apps/chatbot/schema`, `apps/chatbot/infra` and `putnami.lock.json`
  excluded. Then `putnami lint` passed, its fixes touching only the lines the
  migration had changed.
- Suggested fix: `putnami init` in a repository that has a Biome (or ESLint)
  config should keep it rather than add its own; read `biome.jsonc` too; never
  format files the build generates; say in the first `lint` output that it
  wrote files.

## F17: The template's test fails once the template's page is replaced
- When: 00:29 UTC (turn ~245)
- Category: convention
- What happened: `test/app.test.ts` of `typescript-web` asserts the home page
  contains "Welcome to Putnami"; any migrated app fails it.
- Cost: 1 turn, 3 minutes.
- Workaround: replaced by tests of the app (`test/*.test.ts`: the session
  gate through `createTestApp({ app })`, the Fetch adapter, the error
  responses).
- Suggested fix: none needed; a note in the template's README that the test
  goes with the example page would do.
