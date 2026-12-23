# Report, phase A (fourth tooling run): the chatbot from Next.js to Putnami TypeScript

This run tests the Next.js migration tooling of the canary channel after its
latest fixes: `putnami init --from next`, the `@putnami/next` extension
(`putnami next plan`, `putnami next migrate`) and the `migrate-from-next`
skill it installs.

The Vercel AI chatbot now runs on Putnami TypeScript as the project
`apps/web` of a Putnami workspace that keeps pnpm. The whole oracle (69
tests) passes against the compiled production executable, three runs in a
row after the Next.js app was deleted, and once more after the last commit;
`putnami lint,test,build` passes; no `package.json` lists `next`,
`next-auth`, `@vercel/*` or `botid`, and no file imports them. Two oracle
tests changed after the oracle commit: the auth tests once, before any
migration change, for two hydration races of the Next.js app (MAPPING M0b),
and the stop-button test, which pinned the time to the first byte of the
answer (MAPPING M10).

## Versions

| Piece | Version |
|---|---|
| `putnami` CLI (`putnami upgrade --global --channel canary`) | `0.8.0-20261223100606-584b16fd7` (was `0.7.1`) |
| Extension `@putnami/next` (`putnami init --from next --channel canary`) | `0.7.2-20261223100606-584b16fd7` |
| Extension `@putnami/typescript` (`putnami projects create`, canary) | `0.8.0-20261223100606-584b16fd7` |
| Extension `@putnami/dev` | `0.8.0-20261223083045-8e44a2ade` |
| Template `typescript-web` | `0.8.0-20261223100606-584b16fd7` |
| `@putnami/application`, `runtime`, `web`, `ui`, `storage` (pnpm catalog, `https://npm.putnami.dev`) | `0.8.0-20261223100606-584b16fd7` |
| Bun toolchain (`putnami.lock.json`) | 1.4.5 |

The checks the brief asked for passed: the framework packages are exactly
`0.8.0-20261223100606-584b16fd7` (the minimum asked); `putnami init --help`
lists `--from next`; the adoption installed `@putnami/next`, whose `putnami
next` offers `plan` and `migrate`. In the workspace, `putnami upgrade
--channel canary` answered "Already up to date" for the CLI and both
extensions, and moved no dependency ("No extension provides the
deps-upgrade job").

## Results

| Check | Result |
|---|---|
| Existing E2E suite (`tests/e2e/{api,auth,chat,model-selector}.test.ts`) | 23 passed, 0 failed, 0 skipped |
| Characterization tests (`tests/e2e/contract-{api,auth,session,ui}.test.ts`) | 46 passed, 0 failed, 0 skipped |
| Whole oracle on Next.js (`next dev`), before any migration change | 69/69 (twice), then the auth tests 12/12 with `--repeat-each 4` after the fix of F6 |
| Whole oracle, `putnami serve web --port 3000` | 65/69: the 4 tests that wait for `networkidle` time out, because the dev server keeps an event stream open (F12); not run again after the fixes |
| Whole oracle, production executable (`putnami build --projects web --types --compile`, `pnpm start`) | 69/69 three runs in a row with the Next.js app still present, three runs in a row after its deletion, and once after the last commit (34 to 41 s a run) |
| `putnami lint,test,build` | 12 tasks succeeded; 4 project tests passed (`apps/web/test/app.test.ts`) |
| `next`, `next-auth`, `@vercel/*`, `botid` | none in `package.json` files, none imported. `pnpm-lock.yaml` keeps transitive `@vercel/*` packages of `ai` and `drizzle-orm` only |

To run the oracle:

```bash
# PostgreSQL 16; AUTH_SECRET and POSTGRES_URL in .env.local
putnami install
putnami build --projects web --types --compile   # or: pnpm build
PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm test
```

`pnpm test` starts `E2E_SERVER_COMMAND`, by default `pnpm start`, which runs
the database migrations and the compiled executable from `apps/web`.

## Timeline (UTC, 23 December 2026)

| Event | Time |
|---|---|
| Start | 11:29 |
| Canary CLI installed, versions checked | 11:30 |
| Existing suite green on Next.js (23/23, after F1) | 11:34 |
| Oracle green on Next.js (69/69, after F2) | 11:48 (commit 11:50) |
| Adoption (`init --from next`), auth-test races found and fixed (F6) | 11:50 to 12:11 |
| Target project created, plan written | 12:11 |
| All routes, pages, layouts, middleware and actions through `migrate --apply` | 12:11 to 12:13 |
| Spike result, first page served by Putnami, chat streaming (curl, then the browser) | 12:19 |
| First full oracle run on Putnami (`putnami serve`): 65/69 | 12:30 |
| Oracle fully green on the production executable, three runs | 12:44 |
| Next.js app deleted, extension removed, `lint,test,build` green, oracle 3×69 | 12:50 |
| End (report and comparison) | 12:57 |

Wall time: **21 minutes for the characterization step** (11:29 to 11:50,
including the version checks), then **54 minutes for the migration step**
(11:50 to 12:44, the oracle green on the production executable): 21 minutes
for the adoption, of which 15 went to two hydration races of the Next.js app
that the auth tests met once the app had moved (F6, F7); 8 minutes from the
plan to the first page and the stream served by Putnami; 25 minutes from
there to a green oracle on the executable, of which 14 went to the
stop-button test (F14). The finish (delete the app, lint, tests) took 6 more
minutes, and the report and comparison 7.

The brief asks for the streaming spike first. This run did the oracle first,
as the run's instructions ask, and `migrate` moves the stream handler as is,
so the stream was proven on the migrated route itself, the first time the
Putnami app served (MAPPING M3).

## What `plan` and `migrate` did, part by part

"Handled": the tool did it and nothing was changed after. "Manual fix": the
tool did it, a hand change followed. "Not covered": the tool listed it at
most; it was done by hand. Every hand step is an entry of `MAPPING.md`.

| Part of the app | Tool | Detail |
|---|---|---|
| Adoption: app moved under `apps/chatbot`, the suite and `.env.local` kept at the root, root scripts delegating to the app | handled (`init --from next --channel canary`) | Needed `--channel canary` (F4). By hand: the Husky hook (named by `tooling.md`) |
| Target project | handled | `projects create` installed `@putnami/typescript` and ran its setup; example pages deleted by hand, as the skill says |
| Inventory and port order | handled (`plan`) | 143 entries with rule and Putnami path, "No counterpart", `next.config` keys, CSP hosts with a suggested policy, guided steps per file, files no entry reaches by kind |
| 10 route handlers (the stream included) | manual fix | Moved, each method an `endpoint()`, `NextResponse` → `Response`, `maxDuration` dropped; the stream is sent as is (M3). By hand: `api({ prefix: "/api" })` and `.maxBodySize()` (both named) |
| Shared modules (about 120 files) | handled | Copied with the first entry that imported them, imports rewritten, `server-only` removed, `process.env` reads guarded, packages added at the app's versions; `useRef<T>()` given a value |
| `next/link`, `next/navigation`, `next/image`, `next/script`, `next/form` | handled | `Link to`, `src/lib/navigation.ts`, `<img>`, `Script`, `<form>` |
| History `pushState` | handled | `src/lib/history.ts` written and imported by the three modules that call it, each listed (F9 of the previous run is gone) |
| Pages (4) | handled | Wrapped in `page().render()` |
| Layouts (3) | manual fix | `(auth)` wrapped and done; `(chat)` wrapped with `next/headers` left; the root layout copied with `<html>`, fonts and metadata left (M7, F10) |
| `[...nextauth]` route, `next-auth` (credentials, guest, JWT, `next-auth/react`) | not covered | Listed (`auth.md`); `migrate` copied `auth.ts` unchanged; rewritten as cookie sessions, recorded with `plan --ported` (M4, F8) |
| Server actions (3 modules, 6 functions) | not covered | Copied and listed; rewritten as `POST /api/actions/*` plus client modules (M6, F9) |
| Middleware (`proxy.ts`) | not covered | Copied and listed; rewritten as an `http()` middleware, plus an `(auth)` layout loader (M5) |
| Client `process.env` / `NEXT_PUBLIC_BASE_PATH` | manual fix | Reads left as written, one line in `conf/.env.yaml` (M9) |
| Runtime reads at load (`queries.ts`) | manual fix | Guarded by the tool; the database client made lazy by hand (M9) |
| `@vercel/blob` | not covered | Listed; public bucket of `@putnami/storage` (M8) |
| `@vercel/functions`, `botid`, `after()` | not covered | Listed; request-info module, bot check dropped, `waitUntil` a no-op (M8) |
| `instrumentation*.ts`, `@vercel/otel` | not covered | Carried by `--rest` and listed; deleted (M8) |
| `public/`, `favicon.ico`, Open Graph images | manual fix | Carried by `--rest` (images moved to `public/`); `staticFiles()` and the metas by hand |
| Database migrations, `drizzle.config.ts` | manual fix | Carried by `--rest`, their paths listed; re-rooted on `src/` by hand; the start script runs them before the executable |
| Tailwind, `globals.css` | manual fix | Copied; `@source` re-rooted, `tailwindcss`, `bun-plugin-tailwind` and the CSS packages added (M9) |
| Page CSP | manual fix | The plan's policy, plus the two next-themes hashes the browser printed (F13) |
| TypeScript strict flags, `@types/react` 19 | not covered | As `tooling.md` says (F11) |
| Lint config, project tests | manual fix | `--rest` carried the app's Biome config unchanged; re-rooted by hand; `createTestApp` tests written (F15) |
| Finish (delete the app, remove the extension) | handled | `extensions remove` also dropped the app's `includes` entry this time |

In numbers: of the 10 migration entries of `MAPPING.md` (M1 to M9, M10 being
the test change), the tools did 2 with no hand change after (M1, M2), started
3 that needed a hand fix (M3, M7, M9), and listed the other 5, done by hand
(M4, M5, M6, M8, and the server parts of M7). Measured in files, `migrate`
wrote the bulk: 146 files moved or copied with their imports rewritten in the
first commit (`1c88961`), 23 more by `--rest`.

## Reuse

Against the starting commit (`a1e7503`, 187 files), with `git diff -M
--name-status a1e7503 HEAD`:

| Fate | Files |
|---|---|
| Unchanged, same path | 19 (`LICENSE`, `README.md`, `.github`, `.vscode`, `.cursor` files, `migration/` briefs, three of the four `tests/e2e` files, the test helpers and page object) |
| Moved unchanged (R100) | 98 (components, hooks, most of `lib/`, artifacts, `public/` images) |
| Moved and adapted (R64 to R99) | 42 (route handlers, the `(chat)` and `(auth)` layouts, login and register pages, `queries.ts`, `constants.ts`, the components and tools whose imports changed, configs) |
| Changed in place | 7 (`.gitignore`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.json`, `playwright.config.ts`, `tests/e2e/api.test.ts`) |
| Rewritten (deleted, with a new file in its place) | 10 (root layout, the three `actions.ts`, `proxy.ts`, `auth.ts`, the guest, upload and stream routes, the two pages that render `null`) |
| Deleted | 11 (`next.config.ts`, `instrumentation*.ts`, `auth.config.ts`, `[...nextauth]/route.ts`, `postcss.config.mjs`, `vercel*.json`, `sign-out-form.tsx` (unused), `lib/ai/models.test.ts` (no test)) |

Lines, with `git diff --shortstat -M a1e7503 HEAD -- . ':!tests'
':!migration' ':!playwright.config.ts'`, the lockfiles, generated
(`schema/`, `infra/`) and managed files (`AGENTS.md`, `CLAUDE.md`, the
template's `README.md`, root `biome.json`, `.gitattributes`, `.npmrc`) left
out: **1,450 added, 1,021 removed**, in 205 files. The project kept the
app's Biome config, so the moved files kept their formatting. The oracle
adds 855 lines under `tests/` and `playwright.config.ts`; since the oracle
commit, `tests/` changed by 60 lines added and 33 removed (M0b, M10).

## Learning

What I read or ran to learn Putnami, roughly:

- The workspace's `AGENTS.md` (1 KB) and the `migrate-from-next` skill:
  `SKILL.md` and its eight references, whole (about 40 KB). It was the map
  for the run.
- `putnami --help`, `putnami init --help`, `putnami next migrate --help`,
  `putnami next plan --help`, the plan (273 lines) and the output of the
  `migrate` runs (about 12 KB).
- `AI.md` of `@putnami/application` (first 150 lines, 7 KB), of
  `@putnami/web` (first 200 lines, 7 KB) and of `@putnami/storage` (first
  120 lines, 4 KB).
- Guides: `sessions.md` (first 150 lines, 5 KB), `testing.md` (first 80
  lines, 3 KB), a few `grep`s of `data-loading.md`, `configuration.md` and
  `api-reference.md`.
- Type declarations of the session functions, `redirect`, `HttpMiddleware`,
  `Bucket` (1 KB).

About 80 KB in all.

## What I could not migrate

- **The demo base path** (`IS_DEMO`, `basePath`, `assetPrefix`, the
  redirect of `/` in `next.config`): dropped with `NEXT_PUBLIC_BASE_PATH`,
  declared empty (M9).
- **Bot protection** (`botid`, server and client): no counterpart; dropped.
- **Telemetry** (`@vercel/otel` and the AI SDK's OpenTelemetry registration
  in `instrumentation.ts`): dropped; Putnami's telemetry turns on with
  `OTEL_EXPORTER_OTLP_ENDPOINT`.
- **Image optimization** (`next/image`) and **the React Compiler**: plain
  `<img>`, no compiler.
- **Fonts** (`next/font/google` Geist): dropped, no CSS rule reads them.
- **Redis** (resumable streams, IP rate limit): not exercised, under
  Next.js as under Putnami; the code is unchanged.
- **`next-themes`** stays: it does not depend on Next.js.
- **The dev server as a test target**: four oracle tests that wait for
  `networkidle` cannot pass under `putnami serve` (F12); the oracle runs
  against the executable.
- The CI workflows (`.github/workflows`) and the root `README.md` still
  describe the Next.js template.

## What a migration tool should do first

1. **Generate the auth layer for next-auth credentials setups** (F8): the
   server module, the client provider, the session, sign-out and guest
   endpoints, written from `auth.md` almost line by line, and the importers
   rewritten with one `sed`. Today `migrate` copies `NextAuth(...)` into the
   project, which then does not build.
2. **Port server actions and the middleware, not only copy them** (F9):
   each has one shape (an endpoint plus a client module; a path test plus
   `auth()` and `redirect()`).
3. **Move the server reads of layouts to `layout.loader.ts`** (F10), and
   write the root layout's `<Lang>`, `<Title>`, `<Meta>` and providers.
4. **Leave the project buildable and lintable**: write the strict-flag
   relaxations into its `tsconfig.json` (F11) and re-root the carried Biome
   config (F15).
5. **Warn about timing**: the oracle reference could name the dev server's
   open event stream (F12) and "a UI state that lasts until the first byte"
   (F14), the two things that cost the most time on the Putnami side.

## Compared with earlier runs

The earlier runs are `migration/FRICTIONS.md` and `migration/REPORT.md` on
branches `...-phase-a-canary` (run 1) and `...-phase-a-canary-2` (run 2),
hand migrations with the skills of `@putnami/typescript`, and
`...-phase-a-next-tools` (run 3), `...-phase-a-next-tools-2` (run 4) and
`...-phase-a-next-tools-3` (run 5), the three previous runs with `init --from
next`, `next plan` and `next migrate`. They were read with `git show` after
this run's oracle passed on Putnami. The numbers of runs 1 to 4 are those
run 5's report gives.

### Frictions

Against run 5, the previous tooling run:

| Run 5 friction | Now |
|---|---|
| F1: the skill adopts before the oracle, the brief wants the oracle first | **Still there, harmless**: the skill still lists the adoption first; I wrote the oracle first, then adopted, and the skill's own gate (the oracle green on Next.js before any change) held |
| F2: the app's Playwright does not match the pre-installed browser | **Still there** (F1; environment) |
| F3: the mock models never answer: every chat stream is an error | **Still there** (F2; a bug of the starting app) |
| F4: `next dev` hangs compiling a route after an interrupted run | **Not met**; `next dev` was slow on first compiles (F3) |
| F5: after the adoption, nothing lints the files left at the root | **Not checked**: `projects create` wrote a root `biome.json`; I did not check what it covers |
| F6: `projects create` ends with a runtime error until `putnami install` | **Gone**: it ran its setup and the project was ready |
| F7: each `migrate` repeats every copied file's guided steps | **Mostly gone**: the steps print once, in the run that writes the file; the `NEXT_PUBLIC_BASE_PATH` lines still repeat for each module that reads it |
| F8: the `@types/react` pin's file | **Gone**: `tooling.md` names `pnpm-workspace.yaml` `overrides` |
| F9: `migrate` writes the navigation module but not the `pushState` patch | **Gone**: it writes `src/lib/history.ts` and imports it where the app calls `pushState` |
| F10: the left-by-hand list does not see `putnami.react.public` | **Not checked** (declared after the runs) |
| F11: a nested `biome.json` fails under `putnami lint` | **Changed** (F15): `--rest` carries the app's `biome.jsonc`, which works once re-rooted |
| F12: the chat answers faster on Putnami, two timing races show | **Half there** (F14): the stop-button test, same change; the autofocus race of the model selector did not show in 7 full runs on the executable |
| F13: the page CSP blocks next-themes's inline script | **Still there** (F13): the plan now says so, and points at the browser for the hashes; there are two |

New in this run: `init --from next` used `latest` again without
`--channel canary` (F4, gone in run 5, back here because only the CLI had
been upgraded to canary); the adoption moving ignored outputs (F5, minor);
the Next.js auth flows flaky through hydration races once the app moved
(F6); `next start` unusable as a baseline because the app keys its cookie
names on `NODE_ENV` (F7); `migrate` copying the next-auth module unchanged
(F8: run 5 met it but logged it as a "not covered" row, not a friction);
`networkidle` never reached under `putnami serve` (F12); the skill removed
with the extension (F16).

### Side by side

| | Run 1 (canary) | Run 2 (canary-2) | Run 3 (next tools) | Run 4 (next tools 2) | Run 5 (next tools 3) | This run (next tools 4) |
|---|---|---|---|---|---|---|
| Framework packages | 0.7.2 canary | 0.7.2 canary | 0.7.1 | 0.8.0 canary (`…1221123246`) | 0.8.0 canary (`…1222135559`) | 0.8.0 canary (`…1223100606`) |
| Migration driven by | hand, skills | hand, skills | `init --from next`, `plan`, `migrate`, skill | same tools | same tools | same tools, newer release |
| Turns (approximate) | ~140 | ~140 | ~200 | ~155 | ~200 | ~160 (≈40 characterization, ≈105 migration, ≈15 report) |
| Wall time, working | ~61 min | ~65 min | ~99 min | ~85 min (+17 waiting) | ~122 min (~150 with the report) | ~81 min to the end of the finish (~88 with the report) |
| Characterization step | 38 min | 32 min | 36 min | 35 min | 37 min | 21 min |
| Migration step (oracle commit to green on the production executable) | 16 min | 28 min (12 to the dev server) | 52 min (18 to the dev server) | 38 min (17 to the dev server) | 85 min (32 to the dev server) | 54 min (29 to the first page and stream; the dev server never fully green, F12) |
| Frictions logged | 9 | 9 | 14 | 16 | 13 (3 environment) | 16 (5 environment) |
| Mapping entries | 20 | 20 | 15 (+M0) | 19 (+M0) | 11 (+M0) | 10 (+M0, M0b) |
| Lines added / removed outside tests and managed files | 1,235 / 1,051 | 1,509 / 1,151 | 1,603 / 1,561 | 1,321 / 1,342 | 1,471 / 1,090 (formatted alike) | 1,450 / 1,021 |
| Oracle tests | 70 (23 + 47) | 77 (23 + 54) | 62 (23 + 39) | 76 (23 + 53) | 76 (23 + 53) | 69 (23 + 46) |
| Oracle tests changed after the oracle commit | 0 | 0 | 1 | 1 | 2 | 2 (the auth tests before any migration change, and the stop-button test as in runs 4 and 5) |
| Oracle runs green on the production executable | 4 of 5 | 2 of 2 | 6 of 6 after the last fixes | 3 of 3 after the last fixes | 3 of 3, then 228/228 repeated | 7 of 7 after the last fix |

The tools went further again: the adoption needed only the channel flag,
`projects create` left a ready project, `migrate` wrote the `pushState`
patch the app needs, printed each guided step once, and `--rest` carried
the files no route reaches with their scripts and packages. From the plan to
the first page and the stream served by Putnami took 8 minutes, from the
plan to a green oracle on the executable 33. The migration step as a whole
(54 minutes) is shorter than in runs 3 to 5, though not than the hand runs 1
and 2. Two things kept it there: 15 minutes of Next.js hydration races the
auth tests met after the adoption (those runs wrote different auth tests),
and 14 minutes on the stop-button test, which runs 4 and 5 also met; here I
chased three wrong causes before reading the condition that shows the
button. What the tools still leave by hand is the same set as in runs 3 to
5: the auth layer, the server actions, the middleware and the root layouts,
about 25 minutes of this run. The characterization step was shorter because
this run wrote fewer tests (46 against 53), in four files. The turn counts
are estimates, as in the earlier reports.
