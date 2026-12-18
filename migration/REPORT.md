# Report, phase A: the chatbot from Next.js to Putnami TypeScript

The Vercel AI chatbot now runs on Putnami TypeScript (`@putnami/*` 0.7.1,
Bun 1.4.5) as the project `apps/chatbot` of a Putnami workspace. The whole
oracle passes against its production executable, `putnami lint,test,build`
passes, and no file depends on `next`, `next-auth` or `@vercel/*`.

## Results

| Check | Result |
|---|---|
| Existing E2E suite (`tests/e2e/{api,auth,chat,model-selector}.test.ts`) | 23 passed, 0 failed, 0 skipped |
| Characterization tests (`tests/e2e/contract-*.test.ts`) | 48 passed, 0 failed, 0 skipped |
| Whole oracle, production executable | 71 passed, five runs in a row (00:21 to 00:32 UTC) |
| `putnami lint,test,build --projects chatbot` | 13 tasks succeeded; 7 unit tests passed |
| `putnami build --projects chatbot --types --compile` | `serve.bundled-linux-x64`, 167 MB |
| `next`, `next-auth`, `@vercel/*`, `botid` in `package.json` files or imports | none |

The oracle is unchanged since the oracle commit but for one test,
`tests/e2e/api.test.ts` "shows stop button during generation", which now
delays `/api/chat` by one second (`MAPPING.md`, "Notes on the oracle after
the migration"). To run it:

```bash
# PostgreSQL with POSTGRES_URL and AUTH_SECRET in .env.local
putnami install
bun run build:e2e        # putnami build --projects chatbot --types --compile
PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium bun run test:e2e
```

`test:e2e` sets `E2E_SERVER_COMMAND` to `bun run serve:e2e`, which starts the
executable from `apps/chatbot` with `NODE_ENV=production PORT=3000`.

## Timeline (UTC, 17-18 December 2026)

| Event | Time |
|---|---|
| Start | 22:35 |
| Spike result: an endpoint serves the UI message stream to `useChat` | 22:36 (commit 22:37) |
| Existing suite green on Next.js (23/23) | about 22:50 |
| Oracle green on Next.js (71/71) | 23:15 (final oracle commit 23:25, after a race fix) |
| First page served by Putnami (`/`, `/login`, `/register` 200) | 23:41 |
| Chat streaming in Putnami, in the browser | 23:47 (full rendering after F13, 23:55) |
| Oracle fully green on Putnami (71/71, three runs) | 00:26 |
| `putnami lint,test,build` green | 00:29 |
| End | 00:40 |

About two hours: 40 minutes to the oracle, 1 h 10 to an oracle green on
Putnami, 15 minutes of lint, tests and report.

## Reuse

Against the oracle commit (`73550dd`), the 175 files of the app outside
`tests/` and `migration/`, with
`git diff -M50% --name-status 73550dd HEAD` (and a reading of the deleted
files to tell a rewrite from a removal):

| Fate | Files |
|---|---|
| Unchanged, same path | 9 (`LICENSE`, `README.md`, `.env.example`, `playwright.config.ts` (changed at the oracle commit only), two `.github/workflows`, two `.vscode` files, `.cursor/rules/ultracite.mdc`) |
| Moved unchanged (to `apps/chatbot/src/` or `apps/chatbot/public/`) | 90 |
| Moved and adapted | 51 (49 sources, `biome.jsonc` → `biome.json`, `components.json`; the adaptations are mostly import paths, M3-M14) |
| Adapted in place | 3 (`package.json`, `tsconfig.json`, `.gitignore`) |
| Rewritten | 9 (`app/layout.tsx`, `app/(chat)/layout.tsx`, the two `(chat)` pages, `app/(auth)/auth.ts`, `proxy.ts`, and three route handlers whose wrapping and reindenting git counts as a rewrite: `api/auth/guest`, `api/files/upload`, `api/chat/[id]/stream`) |
| Deleted | 13 (`next.config.ts`, `instrumentation*.ts`, `auth.config.ts`, `[...nextauth]/route.ts`, `sign-out-form.tsx` (unused), `lib/ai/models.test.ts` (dead code), `postcss.config.mjs`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vercel.json`, `vercel-template.json`, `.husky/pre-commit`) |

Lines outside `tests/`, `migration/`, lockfiles, generated files
(`schema/`, `infra/`) and the template's `AGENTS.md`/`README.md`:
**1,503 added, 892 removed**, with
`git diff --numstat -M50% 73550dd HEAD` filtered so; the root
`package.json` adds 547 more, of which 522 are the generated `overrides`.
New modules: `lib/auth/{server,client,types}`, `lib/compat/{navigation,link,image}`,
`lib/http/{fetch-handler,request}`, `lib/actions/*` and `api/actions/*`
(server actions), `lib/storage/attachments.ts`, `lib/cached-fetch.ts`,
`lib/env.ts`, `server/{session-gate,migrations,env,csp}.ts`,
`components/shells/*`, `src/main.ts`.

## Learning

What I read or ran to learn Putnami, roughly:

- `putnami --help`, `help --all`, `help init`, `help build`, `help serve`,
  `help lint`, `help projects create` (~15 KB).
- A throwaway workspace (`putnami init web`), its `AGENTS.md`,
  `web/AGENTS.md`, template sources (~15 KB).
- `AI.md` of `@putnami/web` (13 KB), `@putnami/application` (13 KB),
  `@putnami/storage` (7 KB).
- Guides, read in part: `build-a-web-app.md` (14 KB, most), `migration-guide.md`
  (12 KB, whole; it is not about Next.js), `raw-http-streams.md` (2 KB),
  `styling.md` (4.5 KB), `sessions.md` (6 of 11 KB), `http-server.md`
  (middleware, 4 KB), `client-side-features.md` (5 KB), `file-based-routing.md`
  of both packages (4 KB), `configuration.md` of `@putnami/web` (2 KB),
  `plugins.md` (3 KB), `static-files.md` (2 KB).
- Type declarations of the installed packages: `HttpResponse`,
  `ServerOptions`, `SecurityHeadersOptions`, `CspOptions`, storage types
  (~10 KB).
- Greps of the installed bundles, to explain behaviors the docs did not
  (`reactLayout`/`ensureLayoutRoute` for F7, the storage server routes for
  F14): ~4 KB read.

About 120 KB in all, a quarter of it docs about things the migration did not
use in the end (the framework's `action()`, `Stream()`, `@putnami/database`).

## What I could not migrate

- **The demo base path** (`IS_DEMO=1` → `/demo`, `assetPrefix`, the
  redirect of `/`): removed with `NEXT_PUBLIC_BASE_PATH` (M14). Putnami has a
  `basename` in its router types, not tried.
- **Bot protection** (`botid`): no equivalent; dropped (M15).
- **Vercel telemetry** (`@vercel/otel`, `registerTelemetry` of the AI SDK):
  dropped; Putnami's `telemetry()` is not wired (M15).
- **Image optimization** (`next/image`): plain `<img>` (M13).
- **The React Compiler** (`reactCompiler: true`): Bun's build has no Babel
  plugin step; the app runs without it.
- **Fonts** (`next/font/google` Geist): dropped, unused by the CSS (M9).
- **Hardened page CSP**: the default nonce-based policy of Putnami blocked
  the app; the migrated pages send a looser policy (still more than the
  Next.js app, which sent none) (F12).
- **Redis** (resumable streams, IP rate limit) was not exercised: the app
  runs without it, as under Next.js in this run.
- **CI workflows** (`.github/workflows/lint.yml`, `playwright.yml`) still
  call pnpm: they need a step that installs the Putnami CLI, whose install
  command I did not have from the workspace or the packages. They should run
  `putnami lint,test,build` and `bun run build:e2e && bun run test:e2e`.
  The root `README.md` still describes the Next.js template.
- Two workarounds stay until the framework changes: the route group layouts
  live in the root layout (F7), and the chat shell mounts after hydration
  with a 200 ms settle (F15).

## What a migration tool should do first

1. **Freeze the dependency tree before anything else** (F9, F13, M19): the
   costliest bug of the run (a stream frozen at its first word) came from
   re-resolved transitive versions, and nothing pointed at it. Read the old
   lockfile, pin direct dependencies, generate `overrides`, wipe
   `node_modules`.
2. **Keep the project's tooling config** (F16): adopt the existing Biome or
   ESLint config and tsconfig flags instead of the template's, and run lint
   without `--fix` until the formatter matches.
3. **Inventory, then codemod the mechanical 80%**: route handlers to
   `route.ts` with `fetchHandler` (`migration/tools/codemod-routes.py`), the
   `next/*` import swaps to small compat modules, base path and client
   `process.env` reads, `fetch(..., { next })`, `page().render()`. A Next.js
   inventory script should list: route handlers by method, server actions and
   their call sites, client modules that read `process.env`, route group
   layouts, `history.pushState` calls, Vercel packages.
4. **Generate the auth and server-action layers from templates**: the
   cookie session module, the session gate from `middleware`'s matcher, one
   endpoint and one client stub per action. These were the biggest rewrites
   but they follow one shape.
5. **Ship an oracle runner**: the characterization tests caught every
   behavior break of this run (uploads, the frozen stream, the hydration
   races) that build and type-check let through.
