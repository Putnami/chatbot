# Frictions, phase A (canary run 2)

Start: 2026-12-18 16:37 UTC. CLI: `putnami 0.7.2-20261218162135-a9356ad1d` (canary),
upgraded from 0.7.1 with `putnami upgrade --global --channel canary`.

## F1: Playwright of the app does not match the sandbox's Chromium build
- When: 2026-12-18 16:38 UTC (turn ~10)
- Category: environment
- What happened: `pnpm exec playwright test` failed 23/23 with `browserType.launch: Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-1228/...`. The app pins `@playwright/test` 1.61.1 (browser build 1228); the sandbox ships build 1243.
- Cost: 1 turn, 2 minutes.
- Workaround: `playwright.config.ts` reads `PW_CHROMIUM_PATH` into `launchOptions.executablePath` (set to `/opt/pw-browsers/chromium`). The same change makes the web server command configurable (`E2E_SERVER_COMMAND`) so the oracle can run unchanged against the migrated app.
- Suggested fix: none for Putnami; not a framework issue.

## F2: Writing the characterization oracle on Next.js
- When: 2026-12-18 16:41 to 17:09 UTC (turns ~20 to ~50)
- Category: tooling
- What happened: not a Putnami friction, recorded for the cost split. 54 tests added (`tests/e2e/contract-*.test.ts`, `tests/support/`). Found on the way: the mock provider never streamed a reply (fixed in `lib/ai/providers.ts`), `@vercel/blob` needs a token (a local fake blob API), `next/image` crashes on an unknown host, the auth pages have no toaster, the first register on a cold `next dev` loses its session (one retry), a model-selector click races a re-render.
- Cost: ~25 turns, ~30 minutes, most of it waiting for 5-minute suite runs.
- Workaround: see `MAPPING.md`, "Pre-migration changes".
- Suggested fix: an oracle generator (phase B) would start from the route list and the error helper's codes.

## F3: `putnami init` in an existing pnpm repository keeps the Next.js tsconfig as the base
- When: 2026-12-18 17:10 UTC (turn ~60)
- Category: convention
- What happened: `putnami init --project chatbot --project-path apps/chatbot --channel canary` at the repository root worked in 22 s and kept pnpm (it wrote `packages` and a `catalog` into `pnpm-workspace.yaml`, which is good). But the new project's `tsconfig.json` extends `../../tsconfig.json`, which is still the Next.js one (`plugins: [{ name: "next" }]`, `paths: { "@/*": ["./*"] }` relative to the root, `include` of `.next/types`), not the Putnami base a fresh workspace gets (`types: ["bun"]`, `noPropertyAccessFromIndexSignature`...). The root `package.json` and the project are both named `chatbot`. In a fresh workspace (the spike) the root is a Bun workspace instead.
- Cost: 1 turn, 3 minutes.
- Workaround: copied the fresh workspace's root `tsconfig.json`, set `paths` in the project, renamed the root package `chatbot-workspace`.
- Suggested fix: when the root `tsconfig.json` exists and is not Putnami's, write the base under another name (or warn); refuse a project name that equals the root package name.

## F4: pnpm 12 refuses the `bun` peer that `bun-plugin-tailwind` pulls in
- When: 2026-12-18 17:13 UTC (turn ~63)
- Category: tooling
- What happened: after adding `bun-plugin-tailwind` (as `doc/styling.md` says), `putnami install` failed with `ERR_PNPM_IGNORED_BUILDS ... Ignored build scripts: bun@1.4.5`. pnpm auto-installs the `bun` peer; with its build ignored, `node_modules/.bin/bun` is a shim that prints "Bun's postinstall script was not run".
- Cost: 2 turns, 3 minutes.
- Workaround: `allowBuilds: { bun: true }` in `pnpm-workspace.yaml`.
- Suggested fix: in a pnpm workspace, have `putnami deps add`/the styling doc set `allowBuilds` for `bun`, or document it.

## F5: `putnami upgrade` inside the workspace prints a completion error
- When: 2026-12-18 17:11 UTC (turn ~61)
- Category: tooling
- What happened: `putnami upgrade --channel canary` in the workspace: `! Shell completions: generate bash completion: fork/exec /home/user/chatbot/.putnami/bin/putnami: no such file or directory`. Everything else was up to date (CLI 0.7.2-20261218162135-a9356ad1d, `@putnami/typescript` 0.7.2-20261218165805-ea16836d9, `@putnami/*` packages 0.7.2-20261218165805-ea16836d9).
- Cost: none.
- Workaround: none needed.
- Suggested fix: resolve the active CLI binary, not a workspace-local path that does not exist.

## F6: No documented way to feed `session.cookieSecret` from an existing environment variable
- When: 2026-12-18 17:16 UTC (turn ~70)
- Category: doc
- What happened: `doc/sessions.md` says the cookie store derives its key from "an existing base64 `AUTH_SECRET`", but only shows the secret in YAML (`session.cookieSecret`). `@putnami/runtime`'s `doc/configuration.md` binds a field to a variable with `Env()` in a definition you own; `SessionConfig` is the framework's, and the docs do not say which variable name overrides `session.cookieSecret` (nor whether `${AUTH_SECRET}` is interpolated in YAML). Reading the bundled runtime source did not settle it in 3 minutes.
- Cost: 3 turns, 5 minutes.
- Workaround: a 60-line signed-cookie session of the app's own (`src/lib/auth/session.ts`, HMAC-SHA256 over `AUTH_SECRET`), used by a global `http()` middleware and the auth endpoints. The Putnami session API is not used.
- Suggested fix: document the environment variable that overrides a framework config field (for example `SESSION__COOKIE_SECRET`), or let `session.cookieSecret` default to `Env('AUTH_SECRET')`/`Env('SESSION_SECRET')`.

## F7: A middleware that returns a native `Response` crashes the request with an unrelated error
- When: 2026-12-18 17:17 UTC (turn ~95)
- Category: error-message
- What happened: the global `http()` middleware that replaces `proxy.ts` returned `new Response(null, { status: 307, headers: { location } })`, as an endpoint may. It type-checked (I had cast it), and every request answered `500 Internal Server Error` with `TypeError: N.rawHeaderEntries is not a function` at `leave (.../@putnami/application/index-v7pe3r28.js)`. Endpoints accept a `Response` ("sent as is"), middlewares do not.
- Cost: 2 turns, 4 minutes.
- Workaround: `HttpResponse.redirect(location, 307)` and `new HttpResponse("pong")`.
- Suggested fix: accept a `Response` from a middleware as endpoints do (`HttpResponse.from(response)`), or fail with "a middleware must return an HttpResponse".

## F8: `public/` is not served until `staticFiles()` is added, and nothing says so
- When: 2026-12-18 17:27 UTC (turn ~125)
- Category: convention
- What happened: the `typescript-web` template has no `public/` folder and its `main.ts` no `staticFiles()`. The moved `public/` (favicon, Open Graph images, `theme-color.js`, preview images) answered the not-found page (`404`, `text/html`), seen only as a browser console error: `Refused to execute script from '/theme-color.js' because its MIME type ('text/html') is not executable`. The oracle did not catch it.
- Cost: 1 turn, 3 minutes.
- Workaround: `.use(staticFiles())` in `main.ts`.
- Suggested fix: have `react()` serve `public/` by default, or warn at build when a project has a `public/` folder and no `staticFiles()`.

## F9: Hydration ends right before `load`, so the app's 100 ms autofocus lands after it and closes a popover opened at once
- When: 2026-12-18 17:24 to 17:28 UTC (turns ~115 to ~127)
- Category: convention
- What happened: against the production executable, the original test `model-selector.test.ts › can select a different model` failed 3 times in 5 (never on Next.js): the popover opened, then closed ~250 ms later. Probing showed `load` at ~474 ms and the textarea taking the focus at ~530 ms: `multimodal-input.tsx` focuses it in a `setTimeout(100)` after mount, which on Putnami runs after `load`, when Playwright already clicked the model selector. Under `next dev` hydration is slower and the order differs.
- Cost: 5 turns, ~8 minutes (a 4-minute failed run, then probes).
- Workaround: the autofocus skips when something other than `body` already has the focus (`multimodal-input.tsx`, 4 lines). Users who click fast had the same bug on Next.js.
- Suggested fix: none required in the framework; a migration guide could warn that hydration timing relative to `load` changes, which surfaces focus and timer races in E2E suites.

## Compared with earlier runs

The two earlier runs are `migration/FRICTIONS.md` and `migration/REPORT.md` on
`work/adoring-thompson-4y8k45-phase-a` (`@putnami/*` 0.7.1) and
`work/adoring-thompson-4y8k45-phase-a-canary` (first canary run,
`0.7.2-20261218123356-e1086d477`). They were read only after this run's
oracle passed on Putnami (17:37 UTC). This run used CLI
`0.7.2-20261218162135-a9356ad1d` and `@putnami/*`
`0.7.2-20261218165805-ea16836d9`.

### Frictions of the earlier runs

| Earlier friction | This run | Evidence |
|---|---|---|
| 0.7.1 F1, canary F1: no "Coming from Next.js" guide | still there (not logged) | The installed `migration-guide.md` is about React v1 to v2; I mapped from `AI.md` and the guides instead. |
| 0.7.1 F2: an endpoint returning a `Response` answers `{}` | gone (as in canary) | Spike (M1) and all 9 route handlers (M3) return the `Response` as is. **New, related**: a *middleware* returning a `Response` crashes with `rawHeaderEntries is not a function` (F7). |
| 0.7.1 F6: `init` in an existing repository fails; canary F2: init does not wire the project into `pnpm-workspace.yaml` | gone | `putnami init --project chatbot --project-path apps/chatbot --channel canary` wrote `packages: [apps/chatbot]` and the catalog; `putnami install` installed the project. **New**: the project's `tsconfig.json` extends the root Next.js tsconfig (F3). |
| 0.7.1 F3, canary F4: base tsconfig stricter than moved code, `declaration: true` | changed | This time the base was the old Next.js tsconfig (F3); after copying Putnami's base I turned off the same flags and `declaration` in the project; no TS2742 errors met. |
| canary F3: `bun-plugin-tailwind` blocked by pnpm's build policy | still there | F4: same `ERR_PNPM_IGNORED_BUILDS`, same `allowBuilds: { bun: true }`. |
| canary F5: React 19 types against `@types/react` 18 code | still there | Same 3 `RefObject` errors plus Bun's `typeof fetch`; casts (M2). Not logged as a friction. |
| canary F6: `putnami serve` does not answer at `localhost:3000` | changed | Still true by default (the spike got a proxy at `<project>.localhost:3000`); `putnami serve chatbot --port 3000` puts the app on 3000 (the index moves to 3001), which the oracle used through a root `dev` script. |
| 0.7.1 F10, canary F7: the session secret cannot come from `AUTH_SECRET` | still there | F6. The first canary run fed it through `CONFIG_DATA`; this run wrote its own signed cookie instead. |
| canary F8: `layout.loader.ts` missing from `AI.md` | still there, now cheap | `AI.md` still names only `loader.ts`, but the runtime error says exactly what to do ("put its loader in layout.loader.ts beside its layout.tsx"): 1 turn, not logged as a friction. |
| 0.7.1 F11, canary F9: client code has no `process` | not met | Avoided up front: shared modules read `globalThis.process?.env` (M8). |
| 0.7.1 F7: route group layouts overwrite the root layout | gone (as in canary) | `(chat)` and `(auth)` layouts nest (M12). |
| 0.7.1 F9, F13: re-resolved versions, duplicate packages freezing the stream | gone (as in canary) | pnpm and its lockfile kept. |
| 0.7.1 F12: page CSP cannot be customized | gone (as in canary) | `react({ securityHeaders: { contentSecurityPolicy } })`. |
| 0.7.1 F14: storage file backend `url()` | gone (as in canary) | `bucket.url(key)` → `/_storage/uploads/<key>`, served by `storageServer()` (M10). |
| 0.7.1 F15: pages hydrate after `load`; canary: `model-selector` "flaky on Next.js too" | changed, root cause found | Hydration now ends before `load` (~430 ms vs ~474 ms), but the app's 100 ms autofocus fires after `load` and closes a popover the test opened (F9). The first canary run saw this test fail 1 in 5 runs and 2 in 4 on Next.js; this run fixed the race in the app (4 lines) and it passed 20/20 after. |
| 0.7.1 F16: `putnami lint` ignores `biome.jsonc` | gone (as in canary) | `putnami lint` used the root `biome.jsonc` once its paths were re-rooted. |
| 0.7.1 F17: the template's test fails once its page is replaced | still there | Replaced by two unit tests of the session cookie; not logged. |
| 0.7.1 F5: the mock models answer an error for every model | met again | Same fix in `lib/ai/providers.ts`, before the oracle (MAPPING, "Pre-migration changes"). |

New in this run: F3 (init keeps the Next.js tsconfig as the base), F5
(completion error in `putnami upgrade`), F7 (middleware returning a
`Response`), F8 (`public/` not served without `staticFiles()`; the earlier
runs did not log it), F9 (autofocus race). F1 and F2 are not Putnami's.

### Side by side

| | 0.7.1 run | Canary run 1 | Canary run 2 (this one) |
|---|---|---|---|
| Putnami | CLI and `@putnami/*` 0.7.1 | `0.7.2-20261218123356-e1086d477` | CLI `0.7.2-20261218162135-a9356ad1d`, `@putnami/*` `0.7.2-20261218165805-ea16836d9` |
| Package manager | Bun (pnpm lockfile dropped) | pnpm | pnpm |
| Frictions logged | 17 (15 Putnami) | 9 (8 Putnami) | 9 (6 Putnami, 1 timing race surfaced by Putnami, 2 not Putnami) |
| Turns, about | 245 | 175 | 175 |
| Wall time, start to end | 2 h 05 | 1 h 01 | 1 h 05 (16:37 to 17:42) |
| Characterization: start to oracle commit (spike included) | 50 min (22:35 to 23:25) | 38 min (13:57 to 14:35) | 32 min (16:37 to 17:09) |
| Migration: oracle commit to oracle green on Putnami | 1 h 00 | 16 min | 12 min to the dev server (17:21), 28 min to the production executable with F8 and F9 fixed (17:37) |
| Oracle | 23 existing + 48 = 71 | 23 + 47 = 70 | 23 + 54 = 77 |
| Oracle on Putnami | 71/71, one test changed after the oracle commit | 70/70, no test changed | 77/77 (dev and production), no test changed |
| Unit tests (`putnami test`) | 7 | 2 | 2 |
| App-side workarounds left | Fetch adapter, group layouts in the root layout, hydration gate, CSP rewrite, custom file route, 709 `overrides` | `CONFIG_DATA` from `AUTH_SECRET`, pnpm catalog by hand, `allowBuilds: bun` | own signed session cookie, `allowBuilds: bun`, migrations folder lookup for the executable, autofocus guard |
| Lines added / removed outside tests and generated files | 1,503 / 892 (+522 `overrides`) | 1,235 / 1,051 | 1,509 / 1,151 (includes Biome's import reordering in moved files) |

The characterization step stays the largest fixed cost (30 to 50 minutes in
all three runs). The migration step shrank from an hour on 0.7.1 to under a
quarter of an hour to a first green run on both canary builds; what separates
the two canary runs is mostly what each oracle caught: this run's oracle ran
against the production executable as well, which exposed F8 and F9.
