# Report, phase A (tooling run): the chatbot from Next.js to Putnami TypeScript

This run tests the Next.js migration tooling of the canary channel:
`putnami init --from next`, the `@putnami/next` extension (`putnami next plan`,
`putnami next migrate`) and the `migrate-from-next` skill it installs.

The Vercel AI chatbot now runs on Putnami TypeScript as the project `apps/web`
of a Putnami workspace that keeps pnpm. The whole oracle passes against the
compiled production executable and against `putnami serve`; `putnami
lint,test,build` passes; no `package.json` lists `next`, `next-auth`,
`@vercel/*` or `botid`, and no file imports them. One oracle test changed
since the oracle commit, for a reason logged in M15.

## Versions

| Piece | Version |
|---|---|
| `putnami` CLI (`putnami upgrade --global --channel canary`) | `0.7.2-20261219120029-c50acfb7f` |
| Extensions `@putnami/next`, `@putnami/typescript`, `@putnami/dev` | `0.7.2-20261219120029-c50acfb7f` |
| Template `typescript-web` | `0.7.2-20261219120029-c50acfb7f` |
| `@putnami/application`, `runtime`, `web`, `ui`, `storage` (pnpm catalog: `latest`) | **0.7.1**: npm has no `canary` dist-tag, and `putnami upgrade --channel canary` in the workspace failed its dependencies phase (F6) |
| Bun toolchain (`putnami.lock.json`) | 1.4.5 |

The canary checks the brief asked for passed: `putnami init --help` lists
`--from next`, and `@putnami/next` provides `putnami next plan` and `putnami
next migrate`. The split, canary CLI and extension over 0.7.1 framework
packages, is the cause of F7, F8, F9, F10 and F12: the skill and the codemods
describe a later framework release than the one the workspace resolved.

## Results

| Check | Result |
|---|---|
| Existing E2E suite (`tests/e2e/{api,auth,chat,model-selector}.test.ts`) | 23 passed, 0 failed, 0 skipped |
| Characterization tests (`tests/characterization/{session,api-contract,journeys}.test.ts`) | 39 passed, 0 failed, 0 skipped |
| Whole oracle on Next.js, before any change | 62/62 (and 23/23 for the existing suite first) |
| Whole oracle, production executable (`putnami build --projects web --types --compile`) | 62/62, three runs in a row, twice (before and after `staticFiles()`) |
| Whole oracle, `putnami serve web --port 3000` started by Playwright | 62/62 |
| `putnami lint,test,build` | 13 tasks succeeded; 4 project tests passed (`apps/web/test/app.test.ts`) |
| `next`, `next-auth`, `@vercel/*`, `botid` | none in `package.json` files, none imported, none in `pnpm-lock.yaml` |

To run the oracle:

```bash
# PostgreSQL 16; AUTH_SECRET (64 hex characters) and POSTGRES_URL in .env.local
putnami install
PLAYWRIGHT=True PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium npx playwright test
# against the production executable: start it from apps/web, then the same command
putnami build --projects web --types --compile
(cd apps/web && NODE_ENV=production PORT=3000 PLAYWRIGHT=True \
  ../../.putnami/out/apps/web/~build/compile/serve.bundled-linux-x64 &)
```

The Playwright config starts `PLAYWRIGHT_WEB_SERVER` (default `putnami serve
web --port 3000`) unless a server already answers `/ping`. Database
migrations run when the server starts.

## Timeline (UTC, 19 December 2026)

| Event | Time |
|---|---|
| Start | 18:26 |
| Existing suite green on Next.js (23/23) | 18:35 |
| Oracle green on Next.js (62/62) | 19:00 (commit 19:02) |
| Adoption (`putnami init --from next --apply`) committed | 19:10 |
| First page served by Putnami (`/` 200 with a guest session) | 19:18 |
| Spike result: a Putnami endpoint serves the UI message stream | 19:20 (commit 19:20) |
| Chat streaming in Putnami, in the browser (first oracle run: 55/62) | 19:23 |
| Oracle fully green on Putnami: dev server | 19:26 (commit 19:27) |
| Oracle fully green on Putnami: production executable, 3 runs | 19:53 (commit 19:54) |
| `putnami lint,test,build` green | 19:58 |
| End | 20:10 |

Wall time: **36 minutes for the characterization step** (oracle written and
green on Next.js, from 18:26 to 19:02) and **52 minutes for the migration
step** (19:02 to 19:54, of which 18 minutes to a green oracle on the dev
server and 27 minutes for the finish: removing Next.js, lint, the production
executable and its flaky tests), then about 15 minutes of report.

The spike came after the oracle, not before it: the brief of this run asked
for the characterization tests first, then the migration with the tools, and
the stream was proven directly in the migration (M1).

## What `plan` and `migrate` did, part by part

"Handled": the tool did it and nothing was changed after. "Manual fix": the
tool did it, a hand change followed. "Not covered": the tool listed it at
most; it was done by hand. Every hand step is an entry of `MAPPING.md`.

| Part of the app | Tool | Detail |
|---|---|---|
| Adoption: app moved under `apps/chatbot`, `@putnami/next` declared, Next.js scripts kept running | handled (`init --from next`) | Also moved `migration/` into the app (F4); extension resolved on `latest` (F3) |
| Target project, TypeScript wiring | not covered | `projects create` needed `@putnami/typescript` installed by hand, which dropped `@putnami/next` (F5); `@/*`, `allowJs`, strict flags, `@types/react` 19 by hand (M14) |
| Inventory and port order | handled (`plan`) | 140 entries with their rule and Putnami path; "No counterpart" listed the catch-all route and the `next.config` keys. Missed `instrumentation*.ts`, `lib/db/migrate.ts`, `public/` and six dead modules, and listed the oracle's helpers as shared modules (F13) |
| 10 route handlers (`app/**/route.ts`) | manual fix | `migrate` moved them, made each export an `endpoint()`, swapped `NextResponse`/`NextRequest`, dropped `maxDuration`. By hand: `api({ prefix: "/api" })`, the `toHttpResponse` wrapper (F9, M1), `.maxBodySize()` on the upload, the guest route body (M2, M3) |
| Shared modules (components, hooks, lib, artifacts: 111 files) | handled | Copied with the first entry that imported them, imports through `@/` and relative ones rewritten; `server-only` imports removed |
| `[...nextauth]` catch-all route | not covered | Listed under "No counterpart"; replaced by the session and sign-out endpoints (M3) |
| `next-auth` (credentials, guest, JWT callbacks, `next-auth/react`) | not covered | Listed (auth.md); rewritten as cookie sessions (M3) |
| Server actions (3 modules, 6 functions) | not covered | Copied and listed; rewritten as `POST /api/actions/*` plus client modules (M4) |
| Middleware (`proxy.ts`) | not covered | Copied unchanged; rewritten as an `http()` middleware (M5) |
| Pages (4) | manual fix | Wrapped in `page().render()`, `next/link` → `Link to`. By hand: two loaders for the signed-in redirect, two external links to `<a>` (M9) |
| Root and group layouts (3) | not covered | Copied unchanged; rewritten with `layout().render()`, a loader, `<Lang>`/`<Title>`/`<Meta>`; group layouts as components (F8, M8) |
| `next/navigation` (9 importers) | not covered | Listed; module and import swap by hand (M6) |
| `next/image` | handled | → `<img>` |
| `next/script` (pyodide) | manual fix | → `Script` of `@putnami/web`, absent from 0.7.1; replaced by an effect (F7, M8) |
| `next/font/google`, `next/headers` | not covered | Listed; fonts dropped (unused by CSS), cookie read in the layout loader (M8) |
| Client `process.env` (`NEXT_PUBLIC_BASE_PATH`) | manual fix | Guarded in 9 files, missed in 4; module-level reads in `lib/constants.ts` and `lib/ai/models.ts` by hand (M7) |
| `fetch(url, { next: { revalidate } })` | manual fix | Rewritten to `fetchWithRevalidate` with the module written; one lint error in the generated module fixed (F14) |
| `useRef<T>()` / `RefObject` | manual fix | One `useRef` given a value; three `RefObject<T \| null>` casts by hand, as migrate said |
| `@vercel/blob` | not covered | Listed; public bucket of `@putnami/storage` plus a read endpoint (F10, M10) |
| `@vercel/functions`, `botid`, `after()` | not covered | Listed; request-geo module, bot check dropped (M11) |
| `instrumentation*.ts`, `@vercel/otel`, `@vercel/analytics` | not covered | Not listed; dropped (M11) |
| Build-time database migrations | not covered | Not listed; run before the server starts (M13) |
| `public/`, `favicon.ico`, Open Graph images | not covered | Not listed; copied to `public/`, metas rendered, `staticFiles()` added (M8) |
| Tailwind, `globals.css` | manual fix | `globals.css` copied to `src/lib/`; its `@source` path re-rooted by hand, PostCSS replaced by `bun-plugin-tailwind` (M14) |
| Dependencies | not covered | `putnami deps add` of the app's packages, as tooling.md says |
| Lint config, CSP, hydration gate | not covered | M12, M14, F11 |
| Finish (delete the app, remove the extension) | manual fix | `putnami extensions remove @putnami/next` left `putnami.workspace.json` to edit by hand, and the next `putnami install` reinstalled the extension until it was edited |

In numbers: of the 15 `MAPPING.md` entries, `migrate` did 2 with no hand
change after (M2, and the pages of M9), started 3 that needed a hand fix
(M1, M7, M14's stylesheet), and listed the other 10 for hand work.

## Reuse

Against the starting commit (`a1e7503`, 183 files outside `migration/`), with
`git diff -M --name-status a1e7503 HEAD`:

| Fate | Files |
|---|---|
| Unchanged, same path | 14 (`LICENSE`, `README.md`, two `.github/workflows`, two `.vscode` files, `.cursor/rules/ultracite.mdc`, and seven of the eight original `tests/` files) |
| Moved unchanged (to `apps/web/src/`, `apps/web/public/`) | 88 |
| Moved and adapted | 47 (the route handlers `migrate` moved that git pairs with their originals, the codemodded components and hooks, the `(auth)` layout, `artifacts/actions.ts`, `components.json`, `biome.jsonc`, `drizzle.config.ts`, the files Biome reordered) |
| Adapted in place | 7 (`package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.json`, `.gitignore`, `playwright.config.ts`, `tests/e2e/api.test.ts` (M15)) |
| Rewritten (git: delete + add) | 12 (`app/layout.tsx`, `app/(chat)/layout.tsx`, the two `(chat)` pages (one-line files git does not pair), `app/(auth)/auth.ts`, both `app/**/actions.ts`, `proxy.ts`, `api/auth/guest`, `api/files/upload`, `api/chat/[id]/stream`, `.env.example`) |
| Deleted | 15 (`next.config.ts`, `instrumentation.ts`, `instrumentation-client.ts`, `auth.config.ts`, `[...nextauth]/route.ts`, `postcss.config.mjs`, `vercel.json`, `vercel-template.json`, `.husky/pre-commit`, and five dead modules plus `lib/ai/models.test.ts` that nothing imported (F13)) |

Lines outside `tests/`, `migration/`, the lockfile and generated or managed
files (`schema/`, `infra/`, `.agents/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`,
the template's `README.md`, root `biome.json`, `putnami.lock.json`): **1,603
added, 1,561 removed** (`git diff --shortstat -M a1e7503 HEAD -- . ':!tests'
':!migration' ...`); the removed side counts the deleted Next.js files. The
oracle adds 983 lines under `tests/` and `playwright.config.ts`.

## Learning

What I read or ran to learn Putnami, roughly:

- The workspace's `AGENTS.md` and `apps/web/AGENTS.md` (4 KB).
- The `migrate-from-next` skill: `SKILL.md` and its eight references
  (`mapping`, `auth`, `middleware`, `pages`, `services`, `tooling`, `oracle`,
  `gaps`), whole (about 30 KB). It was the map for the whole run.
- `putnami init --help`, `putnami next migrate --help`, the output of
  `putnami next plan` and of each `migrate` (about 25 KB of output).
- `AI.md` of `@putnami/web` (first 120 lines, 6 KB), `@putnami/application`
  (first 140 lines, 7 KB), `@putnami/storage` (first 80 lines, 4 KB).
- Guides: `sessions.md` (10 KB), `endpoint-builder.md` (first 200 lines,
  6 KB), the middleware section of `http-server.md` (2 KB), `raw-http-streams.md`
  (2 KB), the top of `configuration.md` of `@putnami/application` and of
  `@putnami/web` (4 KB), `testing.md` (`createTestApp`, 3 KB),
  `static-files.md` (1 KB).
- Type declarations and greps of the bundles, to explain three 0.7.1
  behaviors the skill does not describe: `security-headers.*.d.ts`, the
  storage server's route (F10), `http-response.d.ts` (about 6 KB).

About 110 KB in all.

## What I could not migrate

- **The demo base path** (`IS_DEMO=1` → `/demo`, `assetPrefix`, the redirect of
  `/`): dropped with `NEXT_PUBLIC_BASE_PATH` (M7).
- **Bot protection** (`botid`): no counterpart; dropped (M11).
- **Telemetry** (`@vercel/otel`, the AI SDK's `registerTelemetry`): dropped (M11).
- **Image optimization** (`next/image`) and **the React Compiler**: plain
  `<img>`, no compiler (no counterpart in Bun's build).
- **Fonts** (`next/font/google` Geist): dropped, no CSS rule reads them.
- **Redis** (resumable streams, IP rate limit): not exercised, as under Next.js
  in this run.
- **CI workflows** (`.github/workflows/lint.yml` runs `pnpm check`, which no
  longer exists; `playwright.yml` installs pnpm and Node only) and the root
  `README.md`, which still describes the Next.js template. The lint-staged
  commit hook went with the Next.js app's tooling.
- Workarounds that stay until the framework release the skill describes is
  the one installed, each marked "Putnami gap" in a comment: the
  `toHttpResponse` wrapper (F9), the group layouts rendered by the root layout
  (F8), the upload read endpoint (F10), the hydration gate and the file input
  rendered after hydration (F11), pyodide loaded from an effect (F7), the
  `pushState` patch of `lib/navigation.ts` (gaps.md), the 64-hex session
  secret (F7).

## What a migration tool should do first

1. **Resolve one release for everything.** Most of this run's frictions come
   from a canary extension and skill over 0.7.1 framework packages (F6, F7).
   `init --from next` should pin the framework packages to the channel of the
   extension it installs, or refuse with the versions it found.
2. **Port layouts, the middleware and server actions, not only copy them.**
   `migrate` moved route handlers and pages well and copied 111 modules with
   correct imports, the most tedious part. What it left by hand followed one
   shape each time: a layout to `layout().render()` with its loader, the
   middleware to an `http()` middleware from its matcher, each server action
   to an endpoint plus a client function of the same signature, `next/navigation`
   to one module. Those four are templates, and they were most of the hand work.
3. **Generate the auth layer for next-auth credentials setups**: the
   `auth()`/`signInUser()`/`verifyCredentials()` module, the client
   `SessionProvider`, and the session and sign-out endpoints were written
   from auth.md almost line by line.
4. **Plan the files no import reaches**: `instrumentation.ts`, build scripts,
   migrations, `public/`, dead code, so that none disappears with the old app.
5. **Ship the oracle helpers**: the Vercel Blob stand-in, an
   environment-driven Playwright config, contract tests from the route list.
   Writing the oracle was 36 of the 88 minutes.

## Compared with earlier runs

The two earlier canary runs (branches `...-phase-a-canary`, 18 December
13:57, and `...-phase-a-canary-2`, 18 December 16:37) migrated by hand with
the skills of `@putnami/typescript` only, on 0.7.2 canary framework packages.
This run used `init --from next`, `next plan` and `next migrate`, on 0.7.1
framework packages.

### Frictions

| Earlier friction | Now |
|---|---|
| No "Coming from Next.js" guide (run 1, F1) | **Gone**: the `migrate-from-next` skill and its references cover it |
| `putnami init` in a pnpm repository creates a project pnpm does not install (run 1, F2) | **Gone**: `putnami install` lists the project in `pnpm-workspace.yaml` and writes the catalog |
| Tailwind setup / pnpm refuses the `bun` peer of `bun-plugin-tailwind` (run 1, F3; run 2, F4) | **Gone**: `putnami deps add bun-plugin-tailwind` installed without `allowBuilds` |
| Base tsconfig and stricter flags, Next.js tsconfig kept as base (run 1, F4; run 2, F3) | **Still there, documented**: tooling.md says which flags to turn off; done by hand |
| React 19 types break code written for `@types/react` 18 (run 1, F5) | **Still there, documented**: pinned in `pnpm-workspace.yaml` by hand, as tooling.md says |
| `putnami serve` not at localhost:3000 (run 1, F6) | **Gone**: `--port 3000`, documented in the project's `AGENTS.md` |
| Session secret from the app's `AUTH_SECRET` (run 1, F7; run 2, F6) | **Still there, worse**: auth.md says any 32-character secret works; 0.7.1 wants 64 hex characters (F7) |
| `layout.loader.ts` undocumented (run 1, F8) | **Gone**: pages.md documents it |
| Client `process.env` breaks hydration (run 1, F9) | **Mostly gone**: `migrate` guards the reads it sees; 4 files and 2 module-level reads by hand (M7) |
| Playwright of the app does not match the sandbox's Chromium (run 2, F1) | **Still there** (F1; environment) |
| Writing the oracle on Next.js (run 2, F2) | **Still there**: no generator; 36 minutes here |
| `putnami upgrade` prints a completion error (run 2, F5) | **Gone** |
| A middleware returning a native `Response` crashes (run 2, F7) | **Avoided**: middleware.md says to return an `HttpResponse` |
| `public/` not served until `staticFiles()` is added (run 2, F8) | **Still there**: found by hand after the oracle went green; neither the plan nor the skill names `staticFiles()` |
| Hydration vs the app's 100 ms autofocus (run 2, F9) | **Still there, larger**: on 0.7.1 hydration ends after `load`, not right before it (F11) |

New in this run: the extension resolved on `latest` (F3), adoption moving
`migration/` and running Next.js `build` and `test` at once (F4), the target
project's extension missing then replacing `@putnami/next` (F5), no npm
`canary` dist-tag (F6), the version skew between skill and packages (F7, F12),
group layouts on `/` (F8), returned `Response` sent as `{}` (F9), file storage
URLs (F10), modules no import reaches left out of the plan (F13), and lint's
fix mode (F14). F2 is a Next.js dev-cache hang, environment only. F8, F9 and
F10 are 0.7.1 gaps that the earlier runs, on 0.7.2 packages, did not meet.

### Side by side

| | Run 1 (canary) | Run 2 (canary-2) | This run (next tools) |
|---|---|---|---|
| Framework packages | 0.7.2 canary | 0.7.2 canary | 0.7.1 (npm `latest`) |
| Migration driven by | hand, skills of `@putnami/typescript` | hand, skills of `@putnami/typescript` | `init --from next`, `next plan`, `next migrate`, `migrate-from-next` skill |
| Turns (approximate) | ~140 | ~140 | ~200 |
| Wall time, total | ~61 min | ~65 min | ~104 min |
| Characterization step | 38 min | 32 min | 36 min |
| Migration step (oracle commit to green on the production executable) | 16 min (+7 lint, tests, report) | 28 min (12 to green on the dev server) | 52 min (18 to green on the dev server) |
| Frictions logged | 9 | 9 | 14 |
| Mapping entries | 20 | 20 | 15 (+M0) |
| Lines added / removed outside tests and managed files | 1,235 / 1,051 | 1,509 / 1,151 | 1,603 / 1,561 |
| Oracle tests | 70 (23 + 47) | 77 (23 + 54) | 62 (23 + 39) |
| Oracle tests changed after the oracle commit | 0 | 0 | 1 (M15) |
| Oracle runs green on the production executable | 4 of 5 | 2 of 2 (after F8, F9) | 6 of 6 after the last fixes |

The tools removed most of the earlier frictions and the mechanical work
(10 route handlers and 111 modules in four commands, with their imports), but
this run was slower than both earlier ones. The extra time went to framework
gaps of 0.7.1 that the skill does not describe (F7 to F12: about 45 minutes of
the 52), not to the parts the tools handled; on matching versions, most of
those entries would not exist. The turn count is an estimate, as in the
earlier reports' friction logs; the lines added are higher mostly because of
the workarounds and the restructured layouts.
