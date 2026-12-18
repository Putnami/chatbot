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
- When: 2026-12-18 16:41 to 17:07 UTC (turns ~20 to ~45)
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

