# Report, phase A (second tooling run): the chatbot from Next.js to Putnami TypeScript

This run tests the Next.js migration tooling of the canary channel again:
`putnami init --from next`, the `@putnami/next` extension (`putnami next
plan`, `putnami next migrate`) and the `migrate-from-next` skill it installs,
this time over canary framework packages of the same day.

The Vercel AI chatbot now runs on Putnami TypeScript as the project
`apps/web` of a Putnami workspace that keeps pnpm. The whole oracle passes
against the compiled production executable (three runs in a row) and against
`putnami serve`; `putnami lint,test,build` passes; no `package.json` lists
`next`, `next-auth`, `@vercel/*` or `botid`, and no file imports them. One
oracle test changed since the oracle commit, for a reason logged in M18.

## Versions

| Piece | Version |
|---|---|
| `putnami` CLI (`putnami upgrade --global --channel canary`) | `0.8.0-20261221082107-f34c32b57` (was `0.7.1`) |
| Extension `@putnami/next` (`putnami extensions install @putnami/next --channel canary`, F6) | `0.7.2-20261221082107-f34c32b57` |
| Extension `@putnami/typescript` | `0.8.0-20261221123246-15900aa5a` |
| Extension `@putnami/dev` | `0.8.0-20261221082107-f34c32b57` |
| Template `typescript-web` | `0.8.0-20261220111912-08adec212` |
| `@putnami/application`, `runtime`, `web`, `ui`, `storage` (pnpm catalog, canary) | `0.8.0-20261221123246-15900aa5a` |
| Bun toolchain (`putnami.lock.json`) | 1.4.5 |

The checks the brief asked for passed: the framework packages are exactly
the required `0.8.0-20261221123246-15900aa5a` (`npm view ... dist-tags.canary`
on `https://npm.putnami.dev`, and the installed `package.json` files);
`putnami init --help` lists `--from next`; `@putnami/next` provides `putnami
next plan` and `putnami next migrate`. The sandbox refused `putnami upgrade
--channel canary` inside the workspace (F8); the project was created with
`--channel canary`, which resolved the same canary versions, so the
workspace upgrade had nothing left to move.

## Results

| Check | Result |
|---|---|
| Existing E2E suite (`tests/e2e/{api,auth,chat,model-selector}.test.ts`) | 23 passed, 0 failed, 0 skipped |
| Characterization tests (`tests/characterization/{api-contract,session,stream,journeys}.test.ts`) | 53 passed, 0 failed, 0 skipped |
| Whole oracle on Next.js, before any change | 75/76 in full runs; `model-selector › can select a different model` failed 2 of 3 full runs and passed alone 6 of 6 (F5) |
| Whole oracle, `putnami serve web --port 3000` | 76/76 (one earlier run 75/76, a 503 during a watch restart, F12) |
| Whole oracle, production executable (`putnami build --projects web --types --compile`) | 76/76, three runs in a row, after M17 and M18; before them, 74, 76 and 75 of 76 |
| `putnami lint,test,build --impacted` | 13 tasks succeeded; 4 project tests passed (`apps/web/test/app.test.ts`) |
| `next`, `next-auth`, `@vercel/*`, `botid` | none in `package.json` files, none imported. `pnpm-lock.yaml` keeps `@vercel/oidc` (a dependency of `ai`) and `@vercel/postgres` (an optional peer of `drizzle-orm`), both transitive |

To run the oracle:

```bash
# PostgreSQL 16; AUTH_SECRET and POSTGRES_URL in .env.local and in the shell
putnami install
PLAYWRIGHT=True PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm exec playwright test
# against the production executable: start it from apps/web, then the same command
putnami build --projects web --types --compile
(cd apps/web && NODE_ENV=production PORT=3000 PLAYWRIGHT=True \
  ../../.putnami/out/apps/web/~build/compile/serve.bundled-linux-x64 &)
```

The Playwright config starts `PLAYWRIGHT_SERVER_COMMAND` (default `putnami
serve web --port 3000`) unless a server already answers `/ping`. Database
migrations run when the server starts (M14).

## Timeline (UTC, 21 December 2026)

| Event | Time |
|---|---|
| Start | 12:47 |
| Global canary upgrade refused by the sandbox (F1); oracle written first | 12:48 |
| Existing suite green on Next.js (22/23, F5) | 12:58 |
| Oracle green on Next.js (75/76, F5) | 13:22 (commit 13:23) |
| Waiting for the upgrade to be allowed | 13:27 to 13:44 |
| Canary CLI installed, versions checked | 13:45 |
| Adoption (`putnami init --from next --apply`) committed | 13:47 |
| All routes, pages, layouts and the middleware through `migrate` | 13:49 to 13:51 |
| Spike result, first page served by Putnami, chat streaming (curl) | 13:56 |
| Chat streaming in the browser, oracle fully green on `putnami serve` (76/76) | 14:01 (commit 14:02) |
| Next.js app deleted, extension removed, `lint,test,build` green | 14:06 (commit 14:17) |
| Oracle fully green on the production executable, 3 runs | 14:22 (commit 14:23) |
| End | 14:35 |

Wall time: **35 minutes for the characterization step** (12:47 to 13:23,
with the oracle on Next.js), **17 minutes of waiting** for the upgrade, then
**38 minutes for the migration step** (13:44 to 14:22: 17 minutes to a green
oracle on the dev server, 21 minutes to delete Next.js, lint, test, build the
executable and fix the two timing failures it showed), and about 12 minutes
of report and comparison.

The spike came after the oracle, not before it: the global upgrade was
refused at the start, and the brief of this run asks for the oracle first.
The stream was proven on the first route `migrate` ported (M1).

## What `plan` and `migrate` did, part by part

"Handled": the tool did it and nothing was changed after. "Manual fix": the
tool did it, a hand change followed. "Not covered": the tool listed it at
most; it was done by hand. Every hand step is an entry of `MAPPING.md`.

| Part of the app | Tool | Detail |
|---|---|---|
| Adoption: app moved under `apps/chatbot`, the suite kept at the root, root scripts delegating to the app | manual fix (`init --from next`) | Extension resolved on `latest`, installed by hand on canary (F6); `.env.local` copied back for the suite and the commit hook pointed at the app (F7, M2). `migration/` stayed at the root this time |
| Target project, TypeScript wiring | not covered | `projects create --channel canary` installed `@putnami/typescript` itself and kept `@putnami/next`; `@/*`, `allowJs`, strict flags by hand (M3), `@types/react` 19 pinned by hand (M16), as tooling.md says |
| Inventory and port order | handled (`plan`) | 140 entries with rule and Putnami path, "No counterpart" (catch-all, `images`, `reactCompiler`), `next.config` keys, guided steps per file, and the files no entry reaches by kind (public, metadata images, instrumentation, migrations, tests, config, dead code). `--ported` recorded the 4 hand-ported entries; it then reported none left |
| 11 route handlers | manual fix | `migrate` moved them and made each method an `endpoint()`; a returned `Response`, the stream included, is sent as is (M1). By hand: `api({ prefix: "/api" })`, `.maxBodySize()` on the upload, the guest route body (M4, M5) |
| Shared modules (components, hooks, lib, artifacts: 120 files) | handled | Copied with the first entry that imported them, imports rewritten, `server-only` removed, 45 packages added to `package.json` at the app's versions |
| `fetch(url, { next: { revalidate } })` | manual fix | 3 calls rewritten, `fetchWithRevalidate` written; one lint error in it (F14) |
| `useRef<T>()` / `RefObject` | manual fix | One `useRef` given a value; three `RefObject<T \| null>` casts by hand, as migrate said |
| `[...nextauth]` catch-all route | not covered | Listed under "No counterpart"; replaced by session and sign-out endpoints (M5) |
| `next-auth` (credentials, guest, JWT callbacks, `next-auth/react`) | not covered | Listed (auth.md); rewritten as cookie sessions (M5) |
| Server actions (3 modules, 6 functions) | not covered | Copied and listed; rewritten as `POST /api/actions/*` plus client stubs (M6) |
| Middleware (`proxy.ts`) | not covered | Copied and listed; rewritten as an `http()` middleware, plus an `(auth)` layout loader (M7) |
| Pages (4) | handled | Wrapped in `page().render()`, `next/link` → `Link to` |
| Layouts (3) | manual fix | Copied, `next/link` and `next/script` rewritten, the rest listed; `layout().render()`, loaders, `<Lang>`/`<Title>`/`<Meta>`, fonts and the inline script by hand (M9) |
| External links | not covered | Listed by line ("use `<a href>`"); two links changed by hand |
| `next/navigation` (9 importers) | not covered | Listed; one module and an import swap by hand (M11) |
| `next/image` | handled | → `<img>` |
| `next/script` (pyodide) | handled | → `Script` of `@putnami/web`; its host added to the page CSP by hand (M13) |
| `next/font/google`, `next/headers` | not covered | Listed; fonts dropped (no CSS rule reads them), cookie read in the layout loader (M9) |
| Client `process.env` | manual fix | `NEXT_PUBLIC_BASE_PATH` reads left as written, to declare under `putnami.react.public` (one config line, M12); reads in two shared, non-`"use client"` modules unguarded (F11) |
| `@vercel/blob` | not covered | Listed; public bucket of `@putnami/storage`; its `url()` and `storageServer()` worked as documented (M10) |
| `@vercel/functions`, `botid`, `after()` | not covered | Listed; request-info module, bot check dropped (M8) |
| `instrumentation*.ts`, `@vercel/otel`, `@vercel/analytics` | not covered | Listed under "framework"; dropped (M8) |
| Build-time database migrations | not covered | Listed under "database"; run in a plugin's `migrate()` hook (M14) |
| `public/`, `favicon.ico`, Open Graph images | not covered | Listed; moved, metas rendered, `staticFiles()` added (M15) |
| Tailwind, `globals.css` | manual fix | `globals.css` copied; `@source` re-rooted, packages added (M15) |
| Page CSP | not covered | Not listed; found when hydration failed (F10, M13) |
| Lint config, commit hook, project tests | not covered | Biome config re-rooted on `src/`, hook moved, `createTestApp` tests written |
| Finish (delete the app, remove the extension) | manual fix | `putnami extensions remove @putnami/next` left the include, the skill and index entries (F13) |

In numbers: of the 19 `MAPPING.md` entries (M1 to M19), the tools did 3
with no hand change after (M1, M4's routes but for one line, the pages),
started 4 that needed a hand fix (M2, M12, M15's stylesheet, M16), and
listed or missed the other 12, done by hand. Measured in lines, `migrate`
wrote the bulk: 146 files copied or moved with their imports, against about
1,470 lines written by hand in `apps/web` and the root config.

## Reuse

Against the starting commit (`a1e7503`, 183 files outside `migration/`), with
`git diff -M --name-status a1e7503 HEAD`:

| Fate | Files |
|---|---|
| Unchanged, same path | 14 (`LICENSE`, `README.md`, `.github`, `.vscode`, `.cursor` files, `tests/fixtures.ts`, `tests/helpers.ts`, `tests/pages/chat.ts`, `tests/prompts/utils.ts`, three of the four `tests/e2e` files) |
| Moved unchanged (to `apps/web/src/`, `apps/web/public/`) | 95 |
| Moved and adapted | 39 (route handlers, codemodded components and hooks, the `(auth)` layout, `biome.jsonc`, `drizzle.config.ts`, files the commit hook reformatted) |
| Adapted in place | 8 (`package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.json`, `.gitignore`, `.husky/pre-commit`, `playwright.config.ts`, `tests/e2e/api.test.ts` (M18)) |
| Rewritten (git: delete + add) | 13 (both root and `(chat)` layouts, both `(chat)` pages, `auth.ts`, the three `actions.ts`, `proxy.ts`, the guest and stream routes, `.env.example`, `components.json`) |
| Deleted | 14 (`next.config.ts`, `instrumentation.ts`, `instrumentation-client.ts`, `auth.config.ts`, `[...nextauth]/route.ts`, `postcss.config.mjs`, `vercel.json`, `vercel-template.json`, `lib/db/migrate.ts`, `lib/ai/models.test.ts` (no test, nothing imported it), and four modules nothing imported) |

Lines outside `tests/`, `migration/`, the lockfiles and generated or managed
files (`schema/`, `infra/`, `AGENTS.md`, `CLAUDE.md`, the template's
`README.md`, root `biome.json`, `.gitattributes`, `.npmrc`): **1,321 added,
1,342 removed** (`git diff --shortstat -M a1e7503 HEAD -- . ':!tests'
':!migration' ...`); the removed side counts the deleted Next.js files. The
oracle adds 1,053 lines under `tests/` and `playwright.config.ts`; since the
oracle commit, `tests/` changed by 6 lines (M18).

## Learning

What I read or ran to learn Putnami, roughly:

- The workspace's `AGENTS.md` and `apps/web/AGENTS.md` (4 KB).
- The `migrate-from-next` skill: `SKILL.md` and its eight references, whole
  (about 30 KB). It was the map for the whole run.
- `putnami init --help`, `putnami next plan --help`, `putnami next migrate
  --help`, `putnami projects create --help`, `putnami serve --help`, the
  plan (246 lines) and the output of each `migrate` (about 30 KB).
- `AI.md` of `@putnami/web` and `@putnami/application`, whole (25 KB), and of
  `@putnami/storage` (first 120 lines, 4 KB).
- Guides: `sessions.md` (first 260 lines, 8 KB), the `public` and
  `securityHeaders` sections of `@putnami/web`'s `configuration.md` (4 KB),
  `plugins.md` (first 80 lines, 4 KB), `testing.md` (`createTestApp`, 1 KB),
  `document-management.md` (`Script`, 1 KB).
- Type declarations, to find `configToken`, `SessionConfig` and `redirect`
  (about 3 KB). The serve log's client-env warnings named the two unguarded
  reads (F11).

About 115 KB in all.

## What I could not migrate

- **The demo base path** (`IS_DEMO=1` → `/demo`, `assetPrefix`, the redirect
  of `/`): dropped with `NEXT_PUBLIC_BASE_PATH`, declared empty (M12).
- **Bot protection** (`botid`): no counterpart; dropped (M8).
- **Telemetry** (`@vercel/otel` in `instrumentation.ts`): dropped (M8);
  Putnami's telemetry turns on with `OTEL_EXPORTER_OTLP_ENDPOINT`.
- **Image optimization** (`next/image`) and **the React Compiler**: plain
  `<img>`, no compiler.
- **Fonts** (`next/font/google` Geist): dropped, no CSS rule reads them.
- **Redis** (resumable streams, IP rate limit): not exercised, as under
  Next.js in this run.
- **`next-themes`** stays: it does not depend on Next.js.
- **CI workflows** (`.github/workflows/lint.yml` runs `pnpm check`, which
  the root no longer has) and the root `README.md`, which still describes the
  Next.js template.
- The one workaround for a documented Putnami gap: the `pushState` patch of
  `src/lib/navigation.ts`, marked in a comment.

## What a migration tool should do first

1. **Resolve one channel for everything, and recover from a failed step.**
   `init --from next` installed the extension from `latest` while the CLI and
   its help said canary, then left a workspace that its own rerun refused
   (F6). This time the framework packages matched the skill, and none of the
   0.7.1 gaps of the previous run came back.
2. **Port layouts, the middleware and server actions, not only copy them.**
   As in the previous run, these followed one shape each time and were most
   of the hand work: a layout to `layout().render()` plus its loader, the
   matcher to an `http()` middleware (with the loader that repeats its
   redirect for client navigations), each action to an endpoint plus a client
   stub, `next/navigation` to one module.
3. **Generate the auth layer for next-auth credentials setups**: the server
   module, the client `SessionProvider`, the session, sign-out and guest
   endpoints were written from auth.md almost line by line.
4. **Plan the page CSP**: list the external hosts and inline scripts the app
   loads. Without it the app rendered and did not hydrate, and nothing in the
   plan pointed there (F10).
5. **Ship the oracle helpers**: the oracle was 35 of the 73 working minutes,
   and two of its tests needed care that a generator could take: hold
   streaming requests when asserting in-flight states (F16), and avoid racing
   the app's timers right after load (F15).

## Compared with earlier runs

The earlier runs are `migration/FRICTIONS.md` and `migration/REPORT.md` on
branches `...-phase-a-canary` (run 1, 18 December, hand migration with the
skills of `@putnami/typescript`, 0.7.2 canary packages), `...-phase-a-canary-2`
(run 2, same setup), and `...-phase-a-next-tools` (run 3, 19 December, the
first run with `init --from next`, `next plan`, `next migrate`, over 0.7.1
framework packages). They were read with `git show` after this run's oracle
passed on Putnami.

### Frictions

| Earlier friction | Now |
|---|---|
| No "Coming from Next.js" guide (run 1, F1) | **Gone**: the skill and its references cover it |
| `putnami init` in a pnpm repository creates a project pnpm does not install (run 1, F2) | **Gone**: `putnami install` lists the project and writes the catalog |
| Tailwind / pnpm refuses the `bun` peer of `bun-plugin-tailwind` (run 1, F3; run 2, F4) | **Gone**: `putnami deps add` wrote `allowBuilds: bun: false` itself |
| Base tsconfig and stricter flags (run 1, F4; run 2, F3) | **Still there, documented**: three flags turned off by hand, as tooling.md says |
| React 19 types vs code for `@types/react` 18 (run 1, F5) | **Still there, documented**: pinned in `pnpm-workspace.yaml` (M16) |
| `putnami serve` not at localhost:3000 (run 1, F6) | **Gone**: `--port 3000` |
| Session secret from `AUTH_SECRET` (run 1, F7; run 2, F6; run 3, F7) | **Gone**: `cookieSecret: ${AUTH_SECRET}` works with the run's 44-character secret |
| `layout.loader.ts` undocumented (run 1, F8) | **Gone**: pages.md and `AI.md` document it |
| Client `process.env` breaks hydration (run 1, F9) | **Mostly gone**: one config line for `NEXT_PUBLIC_*`; two shared modules guarded by hand, named by a precise serve warning (F11) |
| Playwright of the app vs the sandbox's Chromium (run 2, F1; run 3, F1) | **Still there** (F2; environment) |
| Writing the oracle on Next.js (run 2, F2) | **Still there**: no generator; 35 minutes here |
| `putnami upgrade` completion error (run 2, F5) | **Not checked**: the workspace upgrade was refused by the sandbox (F8) |
| A middleware returning a native `Response` crashes (run 2, F7) | **Avoided**: the middleware returns an `HttpResponse`, as middleware.md says |
| `public/` not served until `staticFiles()` is added (run 2, F8) | **Gone**: the plan lists `public/` and services.md names `staticFiles()` |
| Hydration vs the app's 100 ms autofocus (run 2, F9; run 3, F11) | **Still there, smaller**: one app fix (M17); no hydration gate needed this time |
| Next.js dev cache hang (run 3, F2) | **Not met** |
| `init --from next` resolves the extension on `latest` (run 3, F3) | **Still there** (F6), and a failed install now leaves a workspace the rerun refuses |
| Adoption moves `migration/` into the app (run 3, F4) | **Gone**: "kept at the root, as not the app's: migration" |
| Target project: TypeScript extension missing, then `@putnami/next` dropped (run 3, F5) | **Gone**: `projects create --channel canary` installed it and kept `@putnami/next` |
| No npm `canary` dist-tag (run 3, F6) | **Gone**: `https://npm.putnami.dev` serves `canary`, the catalog resolved it |
| Skill and codemods ahead of the 0.7.1 packages (run 3, F7, F12) | **Gone**: packages at the required canary; `Script` and `securityHeaders` objects work |
| Group layouts on `/` (run 3, F8) | **Gone**: `(chat)` and `(auth)` layouts nest as in Next.js |
| Endpoints answer a returned `Response` as `{}` (run 3, F9) | **Gone**: sent as is, the stream included (M1) |
| File storage `url()` and the public read route (run 3, F10) | **Gone**: `url()` answers `/_storage/files/...`, served by `storageServer()` |
| Hydration after `load`, early clicks lost (run 3, F11) | **Gone as a framework gap**: no gate; one app race remained (F15) |
| Modules no route imports left without a word (run 3, F13) | **Gone**: the plan lists them by kind |
| `putnami lint` fix mode (run 3, F14) | **Changed**: fixes import order now; a module `migrate` writes fails the app's lint (F14) |

New in this run: the default page CSP stopping hydration without a hint in
the plan (F10), `process.env` guards only in `"use client"` modules (F11), a
503 during a watch restart (F12), extension removal leaving its include, its
skill and its index entries (F13), and a test pinning server speed (F16, also
met by run 3 as its M15). F1, F3, F4 and F8 are sandbox or test-suite issues.

### Side by side

| | Run 1 (canary) | Run 2 (canary-2) | Run 3 (next tools) | This run (next tools 2) |
|---|---|---|---|---|
| Framework packages | 0.7.2 canary | 0.7.2 canary | 0.7.1 | 0.8.0 canary (`...123246-15900aa5a`) |
| Migration driven by | hand, skills | hand, skills | `init --from next`, `plan`, `migrate`, skill | same tools, newer release |
| Turns (approximate) | ~140 | ~140 | ~200 | ~155 (≈45 characterization, ≈110 migration) |
| Wall time, working | ~61 min | ~65 min | ~99 min | ~85 min (plus 17 min waiting for a permission) |
| Characterization step | 38 min | 32 min | 36 min | 35 min |
| Migration step (oracle commit to green on the production executable) | 16 min | 28 min (12 to the dev server) | 52 min (18 to the dev server) | 38 min (17 to the dev server) |
| Frictions logged | 9 | 9 | 14 | 16 (5 environment or suite) |
| Mapping entries | 20 | 20 | 15 (+M0) | 19 (+M0) |
| Lines added / removed outside tests and managed files | 1,235 / 1,051 | 1,509 / 1,151 | 1,603 / 1,561 | 1,321 / 1,342 |
| Oracle tests | 70 (23 + 47) | 77 (23 + 54) | 62 (23 + 39) | 76 (23 + 53) |
| Oracle tests changed after the oracle commit | 0 | 0 | 1 | 1 (the same test) |
| Oracle runs green on the production executable | 4 of 5 | 2 of 2 | 6 of 6 after the last fixes | 3 of 3 after the last fixes (0 of 3 before M17, M18) |

On matching versions, the tooling's second run removed every framework gap
the first one met (F7 to F12 of run 3, about 45 minutes there) and cut the
migration step from 52 to 38 minutes; the time to a green oracle on the dev
server stayed at 17 to 18 minutes, now spent on the parts the tools only
list (auth, actions, layouts, the middleware, navigation, CSP). It is still
slower than run 1's 16 minutes of hand migration, which reused a
characterization suite shaped around the same app; the hand-written lines
fell below run 3's and run 2's. The turn counts are estimates, as in the
earlier reports.
