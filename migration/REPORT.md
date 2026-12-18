# Report, phase A (canary rerun): the chatbot from Next.js to Putnami TypeScript

The Vercel AI chatbot runs on Putnami TypeScript as the project
`apps/chatbot` of a Putnami workspace that keeps pnpm. The whole oracle passes,
unchanged since the oracle commit, against the production executable;
`putnami lint,test,build` passes; no `package.json` lists `next`, `next-auth`,
`@vercel/*` or `botid`, and no file imports them.

Versions, as `putnami upgrade --channel canary` pinned them:

| Piece | Version |
|---|---|
| `putnami` CLI | `0.7.2-20261218123356-e1086d477` |
| Extensions `@putnami/typescript`, `@putnami/dev` | `0.7.2-20261218123356-e1086d477` |
| Template `typescript-web` | `0.7.2-20261218102830-d5957e2f4` |
| `@putnami/application`, `runtime`, `web`, `storage` (pnpm catalog) | `0.7.2-20261218123356-e1086d477` |
| Bun toolchain (`putnami.lock.json`) | 1.4.5 |

## Results

| Check | Result |
|---|---|
| Existing E2E suite (`tests/e2e/{api,auth,chat,model-selector}.test.ts`) | 23 passed, 0 failed, 0 skipped |
| Characterization tests (`tests/e2e/{session,auth-flow,api-contract,stream-protocol,ui-flows}.test.ts`) | 47 passed, 0 failed, 0 skipped |
| Whole oracle, production executable | 70/70 in four of five full runs, including one run of every test twice (140/140) and one run where Playwright started the server itself |
| `putnami lint,test,build` | 11 tasks succeeded; 2 unit tests passed |
| `putnami build --projects chatbot --types --compile` | `serve.bundled-linux-x64`, 167 MB |
| `next`, `next-auth`, `@vercel/*`, `botid` in `package.json` files or imports | none (`@vercel/oidc` and `@vercel/postgres` stay in the lockfile as transitive dependencies of `ai` and `drizzle-orm`) |

The fifth run failed two tests: `model-selector.test.ts › can select a
different model`, which fails the same way on Next.js (2 of 4 runs there:
the option re-renders while it is clicked), and `auth-flow.test.ts › sign out
returns to a guest session`, once, not reproduced in 6 repeats nor in the
three runs that followed.

To run the oracle:

```bash
# PostgreSQL 16, and AUTH_SECRET and POSTGRES_URL in .env.local
putnami install
putnami build --projects chatbot --types --compile
PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm test
```

`pnpm test` sets `ORACLE_SERVER_COMMAND=migration/oracle/serve-putnami.sh`,
which applies the Drizzle migrations and starts the executable from
`apps/chatbot` with `NODE_ENV=production PORT=3000`.

## Timeline (UTC, 18 December 2026)

| Event | Time |
|---|---|
| Start | 13:57 |
| Spike result: an endpoint serves the UI message stream to `useChat` | 14:00 (commit 14:00) |
| Existing suite green on Next.js (23/23) | about 14:05 |
| Oracle green on Next.js (70/70) | 14:31 (commit 14:35) |
| First page served by Putnami (`/` 200 with a guest session) | 14:43 |
| Chat streaming in Putnami, in the browser | 14:44 (commit 14:46) |
| Oracle fully green on Putnami (70/70) | 14:49 (commit 14:51) |
| `putnami lint,test,build` green | 14:53 (commit 14:54) |
| End | 14:58 |

About one hour: 38 minutes to the oracle (most of it writing and stabilizing
the 47 tests on Next.js), 16 minutes from the oracle commit to an oracle
green on Putnami, 7 minutes of lint, tests and report.

## Reuse

Against the oracle commit (`1c1bdae`), the 175 files of the repository
outside `tests/` and `migration/`, with
`git diff -M50% --name-status 1c1bdae HEAD -- . ':!tests' ':!migration'`:

| Fate | Files |
|---|---|
| Unchanged, same path | 11 (`LICENSE`, `README.md`, `.env.example`, `components.json`, `playwright.config.ts`, `.husky/pre-commit`, two `.github/workflows`, two `.vscode` files, `.cursor/rules/ultracite.mdc`) |
| Moved unchanged (to `apps/chatbot/src/` or `apps/chatbot/public/`) | 94 |
| Moved and adapted | 43 (import swaps of M14 to M17, the route handlers of M3, the auth layout and pages, `drizzle.config.ts`, `migrate.ts`) |
| Adapted in place | 6 (`package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.json`, `biome.jsonc`, `.gitignore`) |
| Rewritten | 11 (`app/layout.tsx`, `app/(chat)/layout.tsx`, the two `(chat)` pages, `app/(auth)/auth.ts`, `app/(auth)/actions.ts`, `app/(chat)/actions.ts`, `artifacts/actions.ts`, `proxy.ts`, `api/auth/guest/route.ts`, `api/chat/[id]/stream/route.ts`, which git sees as delete + add) |
| Deleted | 10 (`next.config.ts`, `instrumentation.ts`, `instrumentation-client.ts`, `auth.config.ts`, `[...nextauth]/route.ts`, `sign-out-form.tsx` (unused), `lib/ai/models.test.ts` (dead code), `postcss.config.mjs`, `vercel.json`, `vercel-template.json`) |

Lines outside `tests/`, `migration/`, lockfiles, generated files (`schema/`,
`infra/`) and the files Putnami installs (`AGENTS.md`, `CLAUDE.md`,
`.agents/`, `.claude/`, the template's `README.md`): **1,235 added, 1,051
removed**, with `git diff --numstat -M50% 1c1bdae HEAD` filtered so (the
removed side counts the deleted Next.js files and the old root
`package.json`). New modules: `src/main.ts`, `lib/auth/{index,client,form,middleware}`,
`lib/navigation.ts`, `components/app-link.tsx`, `lib/actions/{auth,chat}`,
7 endpoints for auth and former server actions, `lib/storage.ts`,
`lib/request-info.ts`, `lib/fetch-cache.ts`, `lib/env.ts`, two layout
loaders, `public/theme-color.js`.

## Learning

What I read or ran to learn Putnami, roughly:

- `putnami --help`, `help init`, `serve --help`, `lint --help` (~6 KB).
- A throwaway workspace (`putnami init web --channel canary`): its
  `AGENTS.md`, `web/AGENTS.md`, the template sources (~6 KB), and the
  streaming spike in it.
- `AI.md` of `@putnami/web` (13 KB), `@putnami/application` (13 KB),
  `@putnami/storage` (first half, 4 KB).
- Guides: `migration-guide.md` of `@putnami/web` (12 KB, whole; its
  "After 0.7.1" section was the useful part), `sessions.md` (11 KB),
  `authentication.md` (5 KB of 7), `http-server.md` (middleware and deferred
  work, 6 KB), `file-based-routing.md` of `@putnami/application` (`route.ts`,
  2 KB), `styling.md` (Tailwind, 2 KB), `client-side-features.md` (headings,
  1 KB), `static-files.md` (2 KB), `configuration.md` of `@putnami/runtime`
  (sources and `Env()`, 4 KB), `configuration.md` of `@putnami/web`
  (CSP and `process.env`, 3 KB), greps of `data-loading.md` and
  `file-based-routing.md` (2 KB).
- Type declarations: `session.config.d.ts`, `http-response.d.ts` (3 KB).
- No reading of the bundled framework code was needed.

About 95 KB in all, against some 120 KB for the 0.7.1 run, which also had to
read the framework's bundles to explain two behaviors.

## What I could not migrate

- **The demo base path** (`IS_DEMO=1` → `/demo`, `assetPrefix`, the redirect
  of `/`): removed with `NEXT_PUBLIC_BASE_PATH` (M17).
- **Bot protection** (`botid`): no equivalent; dropped (M19).
- **Vercel telemetry** (`@vercel/otel`, the AI SDK's `registerTelemetry`):
  dropped; Putnami's telemetry turns on with `OTEL_EXPORTER_OTLP_ENDPOINT`,
  not wired to the AI SDK (M19).
- **Image optimization** (`next/image`): plain `<img>` (M15).
- **The React Compiler** (`reactCompiler: true`): Bun's build runs no Babel
  plugin; the app runs without it.
- **Fonts** (`next/font/google` Geist): dropped, unused by the CSS (M11).
- **Redis** (resumable streams, IP rate limit) was not exercised: the app
  runs without it, as under Next.js in this run.
- **CI workflows** (`.github/workflows/lint.yml`, `playwright.yml`) still
  set up pnpm and Node only: they need the Putnami CLI to build the app
  before `pnpm test`. The root `README.md` still describes the Next.js
  template.
- Workarounds that stay until the framework changes: `CONFIG_DATA` built
  from `AUTH_SECRET` (F7), the pnpm `catalog:` and `packages:` written by
  hand (F2), `allowBuilds: { bun: false }` (F3), and the history patch of
  `lib/navigation.ts`, which the app's own `history.pushState` calls need
  under any router (M14).

## What a migration tool should do first

1. **Adopt the repository as it is**: the canary CLI already keeps pnpm, its
   lockfile and the Biome config, which removed the two costliest frictions
   of the 0.7.1 run. What is left is to write the new project into
   `pnpm-workspace.yaml` (packages and catalog) and its `allowBuilds`, and to
   start the project's tsconfig from the source project's flags, without
   `declaration`.
2. **Inventory, then codemod the mechanical part**: route handlers to
   `route.ts` with `endpoint().handle((ctx) => handler(ctx.req))` (a 20-line
   script did all 9 here), the `next/*` import swaps to a small compat set
   (`navigation`, `Link`, `<img>`, `<form>`, `<Script>`), the base path and
   client `process.env` reads, `fetch(..., { next })`, `page().render()`,
   `layout.loader.ts` for each async server layout. The inventory should list
   route handlers by method and those that read big bodies, server actions
   and their call sites, client modules that read `process.env`,
   `history.pushState` calls, inline scripts (for the CSP), Vercel packages.
3. **Generate the auth and server-action layers from templates**: a cookie
   session module with `auth()` of the same shape, the guest-session
   middleware from `middleware`'s matcher, one endpoint and one client
   function of the same signature per server action.
4. **Ship the oracle runner**: an environment-driven Playwright config, the
   Vercel Blob stand-in, and contract tests generated from the route
   handlers. Writing the oracle is now the larger half of the cost.
