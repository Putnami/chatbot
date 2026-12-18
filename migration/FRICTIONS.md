# Frictions, phase A (canary rerun)

Run on the `putnami` CLI 0.7.2 canary (`0.7.2-20261218123356-e1086d477`).
Start: 2026-12-18 13:57 UTC. Each entry is written when it happens.

## F1: no "Coming from Next.js" guide in the installed docs or on putnami.dev
- When: 2026-12-18 14:03 UTC (turn ~8)
- Category: doc
- What happened: `grep -ril "next.js"` over `node_modules/@putnami/*` finds
  nothing, and `https://putnami.dev/llms.txt` lists no page about Next.js or
  about migrating an app from another framework. `@putnami/web`'s
  `doc/migration-guide.md` is about Putnami's own React v1 to v2.
- Cost: ~1 turn, 1 min (searching), then the concepts are mapped by reading
  `AI.md` of `@putnami/web` and `@putnami/application` (about 26 KB).
- Workaround: map the constructs one by one from the two `AI.md` files.
- Suggested fix: a "Coming from Next.js" page: `app/**/route.ts` →
  `src/api/**/route.ts`, `page.tsx`/`layout.tsx` → `page()`/`layout()`,
  server actions → `action()` or endpoints, middleware → `.use()`/plugin,
  `next/navigation` → `useNavigate`/`useParams`, `next/link` → `Link to`.

## F2: `putnami init` in a pnpm repository creates a project pnpm does not install
- When: 2026-12-18 14:37 UTC (turn ~75)
- Category: tooling
- What happened: `putnami init` without flags refused, rightly ("holds the
  markers of typescript at the root: without a terminal init cannot ask which
  to declare"). `putnami init --extension typescript --project chatbot
  --project-path apps/chatbot --channel canary` then kept pnpm (good: the
  lockfile is only touched, not re-resolved, `@types/bun` is added to the root)
  and wrote `apps/chatbot/package.json` with `"@putnami/web": "catalog:"`.
  But it wrote no `packages:` entry and no `catalog:` in
  `pnpm-workspace.yaml`, so `putnami install` printed "Workspace setup
  completed" and installed nothing: `apps/chatbot/node_modules/@putnami` did
  not exist. Tried first in a scratch copy of the repository.
- Cost: ~3 turns, 2 min.
- Workaround: add `packages: [apps/*]` and a `catalog:` with the four
  `@putnami/*` versions to `pnpm-workspace.yaml`; `putnami install` then ran
  pnpm and installed them.
- Suggested fix: when the workspace's package manager is pnpm, have init
  write the project path into `pnpm-workspace.yaml` `packages` and the
  catalog entries into its `catalog`, or fail `putnami install` when a
  project's `catalog:` dependency has no catalog entry.

## F3: the Tailwind setup the docs give fails `putnami install` under pnpm
- When: 2026-12-18 14:38 UTC (turn ~85)
- Category: tooling
- What happened: `doc/styling.md` of `@putnami/web` says to install
  `tailwindcss` and `bun-plugin-tailwind`. `bun-plugin-tailwind` depends on
  the `bun` npm package, whose install script pnpm 12 blocks:
  `putnami install` failed with `ERR_PNPM_IGNORED_BUILDS ... Ignored build
  scripts: bun@1.4.5` and `putnami: deps install: deps install failed`.
- Cost: 1 turn, 1 min.
- Workaround: `allowBuilds: { bun: false }` in `pnpm-workspace.yaml` (the
  toolchain's own Bun is used, the npm `bun` binary is not needed).
- Suggested fix: under pnpm, have `putnami deps add bun-plugin-tailwind`
  (or init) record `bun: false` in `allowBuilds`, or say it in the styling
  page.

## F4: the base tsconfig an application gets emits declarations, and moved code trips three stricter flags
- When: 2026-12-18 14:40 UTC (turn ~110)
- Category: convention
- What happened: `putnami build --projects chatbot` failed `build~types` on
  code that type-checked under Next.js: `noImplicitReturns` (6 places),
  `noPropertyAccessFromIndexSignature` (the mock models, `process.env.X`),
  `allowJs` off (`lib/editor/diff.js`), and, once those were relaxed, 15
  errors TS2742 "The inferred type of 'createDocument' cannot be named without
  a reference to 'Context' from '.pnpm/@ai-sdk+provider-utils...'. This is
  likely not portable", which come from `"declaration": true` in the
  workspace's base `tsconfig.json`. An application project publishes no
  types. The project's `AGENTS.md` does warn about the three extra flags.
- Cost: 3 turns, 2 min.
- Workaround: in `apps/chatbot/tsconfig.json`: `noImplicitReturns: false`,
  `noPropertyAccessFromIndexSignature: false`, `allowJs: true`,
  `declaration: false`.
- Suggested fix: no `declaration` for `type: application` projects; an
  "adopt existing code" mode (or a migration note) that starts from the
  source project's compiler flags.

## F5: React 19 types under the template break `useRef` code written for `@types/react` 18
- When: 2026-12-18 14:39 UTC (turn ~108)
- Category: convention
- What happened: the template pins `@types/react` ^19 (the app had ^18). Three
  call sites failed: `useRef<T>()` without an argument ("Expected 1
  arguments"), `RefObject<HTMLDivElement | null>` not assignable to
  `RefObject<HTMLDivElement>` (two places). Keeping `@types/react` 18 is not an
  option: the template's own code then fails ("Type 'bigint' is not
  assignable to type 'ReactNode'"), seen in the scratch copy.
- Cost: 1 turn, 1 min.
- Workaround: edit the three call sites.
- Suggested fix: none in the framework; a migration guide should list it.

## F6: `putnami serve` does not serve the app at localhost:3000
- When: 2026-12-18 14:41 UTC (turn ~118)
- Category: tooling
- What happened: the oracle (and the Next.js habit) expects the app at
  `http://localhost:3000`. `putnami serve chatbot` started the app on a random
  port (`http://127.0.0.1:26211`) behind its own index, which took
  `localhost:3001` (3000 was busy) and routes by host name
  (`http://chatbot.localhost:3001/`); `curl localhost:3000/api/chat` in the
  spike answered the index page's 404, not the app. `putnami serve --help`
  says `--port  Port for Bun.serve (default: 3000)`, which reads as the app's
  port.
- Cost: ~2 turns, 2 min (the spike, then the first dev run).
- Workaround: iterate against the printed `127.0.0.1:<port>`; run the oracle
  against the production executable, which listens on `PORT`.
- Suggested fix: say in `serve --help` and in the serve output which address
  answers the app itself; a `--direct` (no index) mode for tools that need a
  fixed origin.

## F7: the session secret cannot come from the app's existing `AUTH_SECRET`
- When: 2026-12-18 14:41 UTC (turn ~122)
- Category: missing-feature
- What happened: the first request that touched a session failed with
  `session.cookieSecret is not set: session cookies need it to encrypt their
  values` (500 on every page). The docs say `cookieSecret` accepts an existing
  base64 `AUTH_SECRET` as is (good), but the only ways to set it are YAML
  files, `CONFIG_DATA` or a Cloud secret: no environment variable maps to it,
  and the YAML has no `${VAR}` interpolation. Setting `CONFIG_DATA` from
  `AUTH_SECRET` at the top of `main.ts` works for the compiled executable but
  not under `putnami serve` (still "not set"; the cause was not found).
- Cost: ~3 turns, 2 min.
- Workaround: `src/lib/env.ts` builds `CONFIG_DATA` from `AUTH_SECRET` (the
  production executable and the oracle use it); for `putnami serve`, a
  gitignored `conf/.env.local.yaml` holds `session.cookieSecret`. The unit
  test sets `CONFIG_DATA` before it imports the app.
- Suggested fix: bind `session.cookieSecret` to an environment variable
  (`SESSION_COOKIE_SECRET`, with `AUTH_SECRET` as a documented fallback), as
  `Env()` does for user config.

## F8: a layout's loader is `layout.loader.ts`, which `AI.md` does not say
- When: 2026-12-18 14:42 UTC (turn ~124)
- Category: doc
- What happened: following `AI.md` of `@putnami/web` ("`loader()`
  (`loader.ts`)", "`loader.ts -> server data for /posts`"), the root
  layout's session loader went in `src/app/loader.ts`. The page rendered a
  500: `TypeError: Cannot destructure property 'user' from null or undefined
  value`, in the layout's `useLoaderData()`. `loader.ts` beside `layout.tsx`
  is the loader of the index page; a layout's is `layout.loader.ts`, which
  only `doc/file-based-routing.md` mentions (in a paragraph about dynamic
  segments).
- Cost: 1 turn, 1 min.
- Workaround: rename to `layout.loader.ts` (root and `(chat)`).
- Suggested fix: list `layout.loader.ts` in the routing table of `AI.md`; a
  build warning when a layout calls `useLoaderData()` and has no loader.

## F9: client code that reads `process.env` breaks hydration
- When: 2026-12-18 14:43 UTC (turn ~127)
- Category: convention
- What happened: the page rendered on the server but did not hydrate (the
  send button stayed disabled): `[putnami:hydration] uncaught {message:
  process is not defined}`. `lib/constants.ts` and `lib/ai/models.ts`, shared
  by server and client, read `process.env.PLAYWRIGHT` and
  `process.env.IS_DEMO` at module level. Next.js replaced unknown
  `process.env.X` reads with `undefined` in the client bundle; Putnami
  replaces only `NODE_ENV`. This is now documented in `doc/configuration.md`
  of `@putnami/web` ("Any other `process.env` read ... throws `process is not
  defined` in the browser"), which is what made the fix quick.
- Cost: 1 turn, 1 min.
- Workaround: read those variables through `typeof process === "undefined" ?
  undefined : process.env[name]`.
- Suggested fix: a build warning naming each `process.env.X` (other than
  `NODE_ENV`) left in a client bundle.

## Compared with the 0.7.1 run

The earlier run used `@putnami/*` 0.7.1; its logs are `migration/FRICTIONS.md`
and `migration/REPORT.md` on `work/adoring-thompson-4y8k45-phase-a`. They were
read only after this run's oracle passed on Putnami.

### The earlier frictions

| 0.7.1 | Status on canary | Evidence |
|---|---|---|
| F1 no guide for migrating from Next.js | still there | F1 here: nothing under `@putnami/*/doc` or in `llms.txt` names Next.js. |
| F2 an endpoint returning a Fetch `Response` answers `{}` | **gone** | Spike (M1): `createUIMessageStreamResponse()` returned from `endpoint().handle()` streams `text/event-stream` with its headers; `AI.md` documents "An `HttpResponse` or `Response`: sent as is". No adapter in the app. |
| F3 workspace tsconfig stricter than the code | still there, now documented | The project's `AGENTS.md` names the three extra flags and says a project may turn them off; F4 here. |
| F4 Next.js dev server hangs after a kill | not met | Not a Putnami friction; the dev server was killed and restarted twice without a hang. |
| F5 mock models answer an error for every model | still there | Not a Putnami friction: the same 6-line fix in `lib/ai/providers.ts`, before the oracle. |
| F6 `putnami init` in an existing repository fails on its first sync | **gone**, changed | `putnami init --extension typescript --project chatbot --project-path apps/chatbot` adopted the repository and created the project in one run, keeping pnpm. Without flags and without a terminal it stops with a clear message and the command to run. New: it does not wire the project into `pnpm-workspace.yaml` (F2 here). |
| F7 route group layouts overwrite the root layout | **gone** | `doc/migration-guide.md`, "After 0.7.1: a route group's layout nests"; `(auth)` and `(chat)` layouts nest in the root layout with no workaround (M12). |
| F8 the type step ignores the project tsconfig | **mostly gone**, changed | The project's `declaration: false`, `allowJs` and relaxed flags were honored, and every diagnostic was listed in one run (several per file). Left: the base tsconfig still sets `declaration: true` for an application, which produced the same TS2742 errors until the project turned it off (F4 here). |
| F9 versions drift when the pnpm lockfile is dropped | **gone** | The workspace kept pnpm and `pnpm-lock.yaml`; `putnami install` ran pnpm; no version was re-resolved or pinned by hand. |
| F10 the session secret must be 64 hex characters | **gone**, changed | `doc/sessions.md`: any secret of 32+ characters is derived with HKDF. New: no environment variable maps to `session.cookieSecret` (F7 here). |
| F11 client code has no `process` | still there, now documented | Same error (`process is not defined` at hydration); `doc/configuration.md` of `@putnami/web` now says only `NODE_ENV` is replaced, which made the fix one turn (F9 here). |
| F12 the page CSP cannot be customized | **gone** | `react({ securityHeaders: { contentSecurityPolicy } })` sets the page policy, nonces kept (M22); no middleware rewrite of the header. |
| F13 duplicate package versions froze the stream at its first word | **gone** | pnpm kept the tree; the assistant answer rendered whole on the first try in the browser and in the oracle. |
| F14 the file backend's `url()` is a disk path; `/_storage/*` shadowed by pages | **gone** | `files.url(key)` answered `/_storage/files/<key>`, and the upload test fetches it with Playwright's request context (`Accept: */*`) and gets the bytes (M5). No custom file route. |
| F15 pages hydrate after the `load` event | **gone** | The existing suite clicks right after `page.goto()`; it passed against the Putnami build with no hydration workaround, in four of five full runs (the fifth failed model selection, flaky on Next.js too, and the sign-out flow once, not reproduced in 6 repeats) (`doc/client-side-features.md` now has "Module preloads"). The one flaky test, model selection, is flaky on Next.js too. |
| F16 `putnami lint` ignores `biome.jsonc` and reformats with its own style | **gone**, changed | Init wrote no `biome.json`; `putnami lint` read the app's `biome.jsonc` (ultracite) and its rules. Its `--fix` is still on by default: with the config's paths not yet re-rooted after the move, the first run reformatted 50 files the config meant to exclude (reverted with `git checkout`); that was this run's own config to fix, not a framework fault. |
| F17 the template's test fails once its page is replaced | still there | Not logged as a friction here (1 turn): `test/app.test.ts` asserts "Welcome to Putnami"; replaced by two tests of the app (M23). |

Of 17 earlier frictions, 15 were Putnami's: 11 are gone (F2, F6, F7, F8
mostly, F9, F10, F12, F13, F14, F15, F16), 2 are still there but now
documented (F3, F11), 2 are still there (F1, F17), and 2 were environment
frictions of the Next.js side (F4 not met, F5 met again).

### New frictions in this run

F2 (init does not wire a pnpm workspace), F3 (`bun-plugin-tailwind` blocked
by pnpm's build-script policy), F4's TS2742 part (base `declaration: true`),
F5 (React 19 types against React 18 code), F6 (`putnami serve` address),
F7 (no environment variable for the session secret), F8 (`layout.loader.ts`
missing from `AI.md`). Three of them (F2, F3, F7) come from fixes of the
earlier run: keeping pnpm instead of moving to Bun, and HKDF for the secret.

### Side by side

| | 0.7.1 run | Canary run |
|---|---|---|
| Putnami | CLI 0.7.1, `@putnami/*` 0.7.1 | CLI and `@putnami/*` `0.7.2-20261218123356-e1086d477`, template `typescript-web@0.7.2-20261218102830-d5957e2f4` |
| Package manager | Bun (pnpm lockfile dropped) | pnpm (lockfile kept) |
| Frictions logged | 17 (15 Putnami) | 9 (8 Putnami) |
| Turns, about | 245 | 175 |
| Wall time, start to end | 2 h 05 (22:35 to 00:40) | 1 h 01 (13:57 to 14:58) |
| Start to oracle green on Next.js | 40 min | 38 min |
| Oracle commit to oracle green on Putnami | 1 h 00 (23:25 to 00:26) | 16 min (14:35 to 14:51) |
| Oracle | 23 existing + 48 = 71 | 23 existing + 47 = 70 |
| Oracle on Putnami | 71/71, one test changed after the oracle commit | 70/70, no test changed; 140/140 over a doubled run |
| Unit tests (`putnami test`) | 7 | 2 |
| Workarounds left in the app | Fetch adapter, group layouts in the root layout, hydration gate with a 200 ms settle, CSP header rewrite, custom file route, 709 `overrides` | `CONFIG_DATA` from `AUTH_SECRET`, pnpm catalog by hand, `allowBuilds: bun` |
| Lines added / removed outside tests and generated files | 1,503 / 892 (+522 generated `overrides`) | 1,235 / 1,051 |

The characterization phase cost about the same both times (it is
framework-independent); the migration itself went from an hour to a quarter
of an hour, and every workaround the 0.7.1 run left in the code is gone.
