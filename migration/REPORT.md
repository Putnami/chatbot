# Report, phase A (third tooling run): the chatbot from Next.js to Putnami TypeScript

This run tests the Next.js migration tooling of the canary channel after its
latest fixes: `putnami init --from next`, the `@putnami/next` extension
(`putnami next plan`, `putnami next migrate`) and the `migrate-from-next`
skill it installs.

The Vercel AI chatbot now runs on Putnami TypeScript as the project
`apps/web` of a Putnami workspace that keeps pnpm. The whole oracle passes
against the compiled production executable (three runs in a row, then 228 of
228 with each test repeated three times) and against `putnami serve`;
`putnami lint,test,build` passes; no `package.json` lists `next`,
`next-auth`, `@vercel/*` or `botid`, and no file imports them. Two oracle
tests changed after the oracle commit, both because they pinned a duration
(MAPPING M10).

## Versions

| Piece | Version |
|---|---|
| `putnami` CLI (`putnami upgrade --global --channel canary`) | `0.8.0-20261222125010-ab276918e` (was `0.7.1`) |
| Extension `@putnami/next` (installed by `putnami init --from next --channel canary`) | `0.7.2-20261222110823-4b1b7f687` |
| Extension `@putnami/typescript` (installed by `putnami projects create --channel canary`) | `0.8.0-20261222135559-f2e743d7c` |
| Extension `@putnami/dev` | `0.8.0-20261222110823-4b1b7f687` |
| Template `typescript-web` | `0.8.0-20261222110823-4b1b7f687` |
| `@putnami/application`, `runtime`, `web`, `ui`, `storage` (pnpm catalog, `https://npm.putnami.dev`) | `0.8.0-20261222135559-f2e743d7c` |
| Bun toolchain (`putnami.lock.json`) | 1.4.5 |

The checks the brief asked for passed before any work: a throwaway `putnami
init --channel canary` resolved the framework packages at exactly
`0.8.0-20261222135559-f2e743d7c`; `putnami init --help` lists `--from next`;
an adoption in a throwaway worktree installed `@putnami/next`, whose `putnami
next` lists `plan` and `migrate`. In the workspace, `putnami upgrade
--channel canary` answered "Already up to date" for the CLI and both
extensions, and moved no dependency ("No extension provides the
deps-upgrade job").

## Results

| Check | Result |
|---|---|
| Existing E2E suite (`tests/e2e/{api,auth,chat,model-selector}.test.ts`) | 23 passed, 0 failed, 0 skipped |
| Characterization tests (`tests/e2e/{contract,session,stream,upload,flows}.test.ts`) | 53 passed, 0 failed, 0 skipped |
| Whole oracle on Next.js (`next dev`), before any change | 76/76, three runs |
| Whole oracle, `putnami serve web --port 3000` | 76/76 (first run 75/76: the `pushState` gap, F9) |
| Whole oracle, production executable (`putnami build --projects web --types --compile`, `pnpm start`) | 76/76 three runs in a row, then 228/228 with `--repeat-each 3`; before the fixes of F12 and F13, about one run in three failed one test |
| `putnami lint,test,build` | 13 tasks succeeded; 3 project tests passed (`apps/web/test/app.test.ts`) |
| `next`, `next-auth`, `@vercel/*`, `botid` | none in `package.json` files, none imported. `pnpm-lock.yaml` keeps `@vercel/oidc` (a dependency of `ai`) and `@vercel/postgres` (an optional peer of `drizzle-orm`), both transitive |

To run the oracle:

```bash
# PostgreSQL 16; AUTH_SECRET and POSTGRES_URL in .env.local and in the shell
putnami install
PLAYWRIGHT=True PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm exec playwright test
# against the production executable, which runs the database migrations first
putnami build --projects web --types --compile
E2E_SERVER_COMMAND="pnpm start" PLAYWRIGHT=True pnpm exec playwright test
```

The Playwright config starts `E2E_SERVER_COMMAND` (default `pnpm dev`, which
is `putnami serve web`) unless a server already answers `/ping`, and starts a
local stand-in for the blob store that only the Next.js app used.

## Timeline (UTC, 22 December 2026)

| Event | Time |
|---|---|
| Start | 14:05 |
| Canary CLI installed, framework versions, `init --from next` and `putnami next` checked | 14:08 |
| Existing suite green on Next.js (23/23, after F2 and F3) | 14:16 |
| Oracle green on Next.js (76/76) | 14:39 (commit 14:42) |
| Adoption (`putnami init --from next`) and the flaky-test fix committed | 15:01 |
| Target project created, plan written | 15:02 |
| All 135 plan entries through `migrate --apply` | 15:02 to 15:05 |
| Spike result, first page served by Putnami, chat streaming (curl) | 15:11 |
| Oracle fully green on `putnami serve` (76/76) | 15:14 (commit 15:15) |
| Next.js app deleted, extension removed, `lint,test,build` green | 15:20 |
| Oracle fully green on the production executable, three runs in a row | 16:07 (commit 16:13) |
| End | 16:35 |

Wall time: **37 minutes for the characterization step** (14:05 to 14:42,
including the version checks), then **85 minutes for the migration step**
(14:42 to 16:07): 19 minutes for the adoption (most of it two slow, flaky
runs of the oracle on the moved Next.js app), 13 minutes from the plan to a
green oracle on `putnami serve`, 6 minutes to delete Next.js and pass `lint,
test, build`, and 47 minutes on the production executable, of which about 30
went to two timing races of the app that only the faster server showed
(F12). About 25 minutes of report and comparison followed.

The spike came after the oracle: the brief of this run asks for the oracle
first, and `migrate` moves the stream handler as is, so the stream was
proven on the migrated route itself (MAPPING M1).

## What `plan` and `migrate` did, part by part

"Handled": the tool did it and nothing was changed after. "Manual fix": the
tool did it, a hand change followed. "Not covered": the tool listed it at
most; it was done by hand. Every hand step is an entry of `MAPPING.md`.

| Part of the app | Tool | Detail |
|---|---|---|
| Adoption: app moved under `apps/chatbot`, the suite and `.env.local` kept at the root, root scripts delegating to the app | handled (`init --from next`) | Resolved the extension on canary. By hand: the Husky hook pointed at the app (F5) |
| Target project, TypeScript wiring | manual fix | `projects create --channel canary` installed `@putnami/typescript` and kept `@putnami/next`, then needed `putnami install` (F6); `@/*`, `allowJs`, two strict flags and the `@types/react` 19 pin by hand (M9, F8) |
| Inventory and port order | handled (`plan`) | 135 entries with rule and Putnami path, "No counterpart", `next.config` keys, guided steps per file, files no entry reaches by kind, and a suggested page CSP. Rerun at the end, it said: "No page, route handler or Pages Router source is left on Next.js" |
| 11 route handlers (stream included) | manual fix | Moved, each method an `endpoint()`, `NextResponse` → `Response`, `maxDuration` dropped; the returned stream is sent as is (M1, M2). By hand: `api({ prefix: "/api" })`, `.maxBodySize()` on the upload (both named by the tool) |
| Shared modules (components, hooks, lib, artifacts: about 120 files) | handled | Copied with the first entry that imported them, imports rewritten, `server-only` removed, client `process.env` reads guarded, packages added at the app's versions |
| `next/link`, `next/navigation`, `next/image`, `next/script` | handled | `Link to`, `src/lib/navigation.ts`, `<img>`, `Script`; external links listed by line |
| History `pushState` gap | not covered | Documented in gaps.md, not applied: patched by hand once a test failed (F9) |
| `[...nextauth]` route, `next-auth` (credentials, guest, JWT callbacks, `next-auth/react`) | not covered | Listed (auth.md); rewritten as cookie sessions (M4) |
| Server actions (3 modules, 6 functions) | not covered | Copied and listed; rewritten as `POST /api/actions/*` plus client stubs (M5) |
| Middleware (`proxy.ts`) | not covered | Copied and listed; rewritten as an `http()` middleware, plus an `(auth)` layout loader (M6) |
| Pages (4) | handled | Wrapped in `page().render()` |
| Layouts (3) | manual fix | `(auth)` fully wrapped; `(chat)` wrapped with its server reads listed; the root layout's `<html>`, metadata, fonts, providers and loaders by hand (M7) |
| Client `process.env` / `NEXT_PUBLIC_BASE_PATH` | manual fix | Reads left as written; one block in `conf/.env.yaml` (M9). The left-by-hand lists kept asking after it was declared (F10) |
| `@vercel/blob` | not covered | Listed; public bucket of `@putnami/storage` (M3) |
| `@vercel/functions`, `botid`, `after()` | not covered | Listed; request-info module, bot check dropped, `waitUntil` a no-op (M1) |
| `instrumentation*.ts`, `@vercel/otel` | not covered | Listed under "framework"; dropped (M11) |
| Build-time database migrations | not covered | Listed under "database"; `migrate` copied `lib/db/migrate.ts` on request, rewritten as a plugin `migrate()` hook (M11) |
| `public/`, `favicon.ico`, Open Graph images | not covered | Listed; moved, metas rendered, `staticFiles()` added (M7) |
| Tailwind, `globals.css` | manual fix | Copied; `@source` re-rooted and the CSS-imported packages added (M9) |
| Page CSP | manual fix | The plan's suggested policy was used; next-themes's inline script needed its hash, found in a browser trace (F13) |
| Lint config, project tests | not covered | Biome config ported by hand (F11); `createTestApp` tests written |
| Finish (delete the app, remove the extension) | manual fix | `putnami extensions remove @putnami/next` removed the skill but left `apps/chatbot` in `includes` (M11) |

In numbers: of the 10 migration entries of `MAPPING.md` (M1 to M9 and M11;
M10 is the test changes), the tools did 2 with no hand change after (M8, and
M2 but for the two lines they named), started 3 that needed a hand fix (M1,
M7, M9), and listed the other 5, done by hand (M3, M4, M5, M6, M11), as was
the `pushState` patch (F9). Measured in files, `migrate` wrote the bulk:
about 135 files moved or copied with their imports rewritten.

## Reuse

Against the starting commit (`a1e7503`, 187 files), each file matched with
its counterpart under `apps/web/` and compared after normalizing quotes and
whitespace (the workspace's formatter rewrote every moved file):

| Fate | Files |
|---|---|
| Unchanged, same path | 19 (`LICENSE`, `README.md`, `.env.example`, `.github`, `.vscode`, `.cursor` files, `migration/` briefs, three of the four `tests/e2e` files and the test helpers) |
| Moved unchanged | 8 (`public/` images, `favicon.ico`, the Open Graph images) |
| Moved, reformatted only | 46 |
| Adapted (moved and changed, or changed in place) | 86 (route handlers, codemodded components and hooks, the `(chat)` and `(auth)` layouts, `globals.css`, config files, `tests/e2e/api.test.ts`) |
| Rewritten | 10 (root layout, the three `actions.ts`, `proxy.ts`, `lib/db/migrate.ts`, the stream route, `package.json`, `pnpm-workspace.yaml`, `tsconfig.json`) |
| Deleted | 18 (`next.config.ts`, `instrumentation*.ts`, `auth.ts`, `auth.config.ts`, `[...nextauth]/route.ts`, `postcss.config.mjs`, `biome.jsonc`, `components.json`, `vercel*.json`, `.husky/pre-commit`, `lib/ai/models.test.ts` (no test), four modules nothing imported) |

Lines, with `git diff --shortstat -M a1e7503 HEAD -- . ':!tests'
':!migration' ':!playwright.config.ts'` and the lockfiles, generated
(`schema/`, `infra/`) and managed files (`AGENTS.md`, `CLAUDE.md`, skills,
the template's `README.md`, root `biome.json`, `.gitattributes`, `.npmrc`)
left out: **9,854 added, 12,411 removed**. That count is dominated by the
reformatting: `putnami lint` rewrote every moved file in the workspace's
style (single quotes, 120 columns). With both sides formatted alike (Biome,
double quotes, 80 columns), the app's source changed by **865 lines added
(530 in new files) and 952 removed (472 in deleted files)**, plus **606
added and 138 removed** in configuration (`package.json` files, the ported
`biome.json`, `tsconfig.json`, `conf/`, workspace files, the project test).
The oracle adds 1,055 lines under `tests/` and `playwright.config.ts`; since
the oracle commit, `tests/` changed by 18 lines added and 3 removed (M10).

## Learning

What I read or ran to learn Putnami, roughly:

- The workspace's `AGENTS.md` (1 KB) and the `migrate-from-next` skill:
  `SKILL.md` and its eight references, whole (about 30 KB). It was the map
  for the whole run.
- `putnami init --help`, `putnami context pack --help`, the plan (265 lines)
  and the deduplicated output of the 135 `migrate` runs (about 10 KB).
- `AI.md` of `@putnami/application` and `@putnami/web`, whole (25 KB), and of
  `@putnami/storage` (first 120 lines, 4 KB).
- Guides: `sessions.md` (first 260 lines, 8 KB), `plugins.md` (the plugin
  interface, 3 KB), `static-files.md` (60 lines), the Tailwind section of
  `styling.md`, the `public` section of `configuration.md` (2 KB).
- Type declarations of `redirect`, `Bucket` and `storage` (1 KB), and the
  minified router, to find which event it listens to for history changes
  (`popstate`).

About 90 KB in all.

## What I could not migrate

- **The demo base path** (`IS_DEMO=1` → `/demo`, `assetPrefix`, the redirect
  of `/`): dropped with `NEXT_PUBLIC_BASE_PATH`, declared empty (M9).
- **Bot protection** (`botid`, server and client): no counterpart; dropped.
- **Telemetry** (`@vercel/otel` and the AI SDK's OpenTelemetry registration
  in `instrumentation.ts`): dropped; Putnami's telemetry turns on with
  `OTEL_EXPORTER_OTLP_ENDPOINT`.
- **Image optimization** (`next/image`) and **the React Compiler**: plain
  `<img>`, no compiler.
- **Fonts** (`next/font/google` Geist): dropped, no CSS rule reads them.
- **Redis** (resumable streams, IP rate limit): not exercised, as under
  Next.js in this run.
- **`next-themes`** stays: it does not depend on Next.js.
- **Husky and lint-staged**: dropped with the app; `putnami lint` formats and
  checks. The CI workflows (`.github/workflows`) and the root `README.md`
  still describe the Next.js template.
- The one workaround for a documented Putnami gap: the `pushState` patch of
  `src/lib/navigation.ts`, marked in a comment.

## What a migration tool should do first

1. **Port layouts, the middleware and server actions, not only copy them.**
   As in both earlier tooling runs, these followed one shape each and were
   most of the hand work: a layout to `layout().render()` plus its loader,
   the matcher to an `http()` middleware plus the loader that repeats its
   redirect, each action to an endpoint plus a client stub.
2. **Generate the auth layer for next-auth credentials setups**: the server
   module, the client `SessionProvider`, the session, sign-out and guest
   endpoints were written from auth.md almost line by line, and the importers
   rewritten with one `sed`.
3. **Apply the documented gap workarounds when the code needs them**: the
   `pushState` patch (F9) and the inline-script hashes of the page CSP (F13)
   were both described, and both cost a failing or broken page first.
4. **Port the app's lint config** into the project, in a form `putnami lint`
   accepts (F11).
5. **Ship oracle guidance against timing races**: run the oracle against
   `next start` before the move, and hold streaming answers when asserting an
   in-flight state; the faster Putnami server turned two app races into
   failures, and they were most of this run's debugging (F12).

## Compared with earlier runs

The earlier runs are `migration/FRICTIONS.md` and `migration/REPORT.md` on
branches `...-phase-a-canary` (run 1, hand migration with the skills of
`@putnami/typescript`), `...-phase-a-canary-2` (run 2, same setup),
`...-phase-a-next-tools` (run 3, the first run with `init --from next`,
`next plan` and `next migrate`, over 0.7.1 packages) and
`...-phase-a-next-tools-2` (run 4, the same tools over 0.8.0 canary packages
of 21 December). They were read with `git show` after this run's oracle
passed on Putnami.

### Frictions

Against run 4, the previous tooling run:

| Run 4 friction | Now |
|---|---|
| F1: the canary upgrade of the CLI could not run at the start | **Gone**: the upgrade ran |
| F2: the project's Playwright does not match the preinstalled browser | **Still there** (F2; environment) |
| F3: the suite's 240 s expect timeout makes each failing test cost 4 minutes | **Still there**: every flaky run here took 4.5 minutes instead of 40 seconds; not logged again |
| F4: the mock provider only knows `chat-model`, so every mocked chat errored | **Still there** (F3; a bug of the starting app) |
| F5: one existing E2E test is flaky on the Next.js dev server | **Still there, changed**: the existing suite was stable here, but a characterization test met an app refetch race (M10) and the first runs after the move were slow and flaky |
| F6: `init --from next` resolved the extension on `latest` | **Gone**: it resolved and installed it on canary |
| F7: the adoption moves `.env.local`, which the root suite reads | **Gone**: "the .env files the suite reads stay at the root, and the app got a copy" |
| F8: `putnami upgrade --channel canary` in the workspace was refused | **Gone**: it ran ("Already up to date") |
| F9: `migrate` pulls in almost the whole app on the first route | **Still there, by design**: the first route copied 70 modules; harmless here, since every entry was migrated in one loop |
| F10: the default page CSP stopped hydration without a word in the plan | **Mostly gone**: the plan lists the hosts and suggests a policy, and the page hydrated; one inline-script hash still had to come from the browser (F13) |
| F11: `migrate` guards `process.env` only in `"use client"` modules | **Gone**: it guarded `POSTGRES_URL`, `PLAYWRIGHT` and `IS_DEMO` in shared modules too |
| F12: a 503 while getting a guest session under `putnami serve` | **Not met** |
| F13: extension removal leaves the app's include and the skill | **Partly gone**: the skill and its index entries are removed; the include stays |
| F14: a module `migrate` wrote fails the app's lint | **Not met** (the written `fetch-cache.ts` and `navigation.ts` passed) |
| F15: the faster hydration surfaces the app's autofocus race | **Still there** (F12, same fix in the app) |
| F16: the stop-button test pinned the server's speed | **Still there** (F12, same kind of test change) |

New in this run: the skill's step order against the brief's (F1), the
adoption leaving the root files unlinted (F5), `projects create` ending on a
runtime error until `putnami install` (F6), each `migrate` repeating every
copied file's guided steps (F7), the `@types/react` pin's file (F8), the
`pushState` patch not applied though the app needs it (F9; run 4 applied it
by hand without logging it), guided steps blind to `conf/.env.yaml` (F10), a
project Biome config `putnami lint` refuses (F11; run 4 ported the config
without trouble, and this run's lint was stricter), and the CSP hash (F13).
F2 to F4 are environment or test-suite issues. Of runs 1 to 3's frictions,
those run 4 called gone stayed gone; the Next.js dev cache hang of run 3
came back (F4).

### Side by side

| | Run 1 (canary) | Run 2 (canary-2) | Run 3 (next tools) | Run 4 (next tools 2) | This run (next tools 3) |
|---|---|---|---|---|---|
| Framework packages | 0.7.2 canary | 0.7.2 canary | 0.7.1 | 0.8.0 canary (`...1221123246`) | 0.8.0 canary (`...1222135559`) |
| Migration driven by | hand, skills | hand, skills | `init --from next`, `plan`, `migrate`, skill | same tools | same tools, newer release |
| Turns (approximate) | ~140 | ~140 | ~200 | ~155 | ~200 (≈55 characterization, ≈125 migration, ≈20 report) |
| Wall time, working | ~61 min | ~65 min | ~99 min | ~85 min (+17 waiting) | ~122 min (to the green production oracle; ~150 with the report) |
| Characterization step | 38 min | 32 min | 36 min | 35 min | 37 min |
| Migration step (oracle commit to green on the production executable) | 16 min | 28 min (12 to the dev server) | 52 min (18 to the dev server) | 38 min (17 to the dev server) | 85 min (32 to the dev server, 13 of them from the plan) |
| Frictions logged | 9 | 9 | 14 | 16 | 13 (3 environment) |
| Mapping entries | 20 | 20 | 15 (+M0) | 19 (+M0) | 11 (+M0) |
| Lines added / removed outside tests and managed files | 1,235 / 1,051 | 1,509 / 1,151 | 1,603 / 1,561 | 1,321 / 1,342 | 9,854 / 12,411 raw (reformatted); 1,471 / 1,090 with both sides formatted alike |
| Oracle tests | 70 (23 + 47) | 77 (23 + 54) | 62 (23 + 39) | 76 (23 + 53) | 76 (23 + 53) |
| Oracle tests changed after the oracle commit | 0 | 0 | 1 | 1 | 2 (one on Next.js, one the run 4 test) |
| Oracle runs green on the production executable | 4 of 5 | 2 of 2 | 6 of 6 after the last fixes | 3 of 3 after the last fixes | 3 of 3, then 228/228 repeated, after the last fixes |

The tools went further than in run 4: the adoption needed no channel or
`.env.local` repair, shared modules had their `process.env` reads guarded,
the plan suggested a CSP that let the page hydrate, and the time from the
plan to a green oracle on the dev server fell to 13 minutes (one loop of
`migrate --apply` over the 135 entries, then the hand-ported auth, actions,
middleware and layouts). The migration step as a whole was longer, for two
reasons outside the tools: the adoption's first oracle runs on the moved
Next.js app were slow and flaky (19 minutes), and the two timing races of
the app that run 4 also met took 30 minutes to isolate here, since traces
slowed the browser enough to hide them. The raw line count is not
comparable: this run let the workspace's formatter rewrite every moved file,
which run 4 avoided by keeping the app's Biome config; formatted alike, the
hand-written change is close to run 4's. The turn counts are estimates, as in
the earlier reports.
