# Frictions, phase A (run with the `@putnami/next` migration tooling, third run)

Start: 2026-12-22T14:05:02Z. Tooling: `putnami` CLI `0.8.0-20261222125010-ab276918e`
(canary), framework packages `0.8.0-20261222135559-f2e743d7c`, `@putnami/next`
`0.7.2-20261222110823-4b1b7f687`.

## F1: The skill adopts before the oracle, the brief wants the oracle first
- When: 2026-12-22T14:07Z (turn ~8)
- Category: convention
- What happened: `migrate-from-next` step 1 is "Adopt" (`putnami init --from next`, which moves the app to `apps/chatbot`), step 2 the oracle. The brief asks for the characterization tests green on Next.js "before any migration change".
- Cost: 1 turn, 2 minutes (probed the adoption in a throwaway worktree to check the gate, then reverted to the brief's order).
- Workaround: wrote the oracle in the starting layout (tests at the root, HTTP and browser only), committed it, then adopted. The adoption keeps `tests/` and `playwright.config.ts` at the root, so the oracle is unchanged by the move.
- Suggested fix: let the skill say the oracle may come first when the app is at the root: the adoption leaves the suite where it is, so the order does not matter for the suite.

## F2: The app pins a Playwright whose browser is not the pre-installed one
- When: 2026-12-22T14:15Z (turn ~18)
- Category: environment
- What happened: `@playwright/test@1.61.1` looks for `chromium_headless_shell-1228`; the machine has build 1243. All 23 tests failed with `browserType.launch: Executable doesn't exist`.
- Cost: 2 turns, 3 minutes.
- Workaround: `launchOptions.executablePath` from `PLAYWRIGHT_CHROMIUM_PATH` in `playwright.config.ts` (unset: unchanged behavior).
- Suggested fix: none for Putnami; environment-specific.

## F3: The mock models never answer: every chat stream is an error
- When: 2026-12-22T14:27Z (turn ~33)
- Category: environment
- What happened: in test mode `getLanguageModel(modelId)` asks the mock `customProvider` for the real model id (`moonshotai/kimi-k2.5`), but the mock provider only has `chat-model` and `title-model`, so `streamText` fails and the stream is `data-waiting-status`, `error: "Oops, an error occurred!"`, `[DONE]`. The existing suite passed anyway: it only checks that the assistant bubble has some text.
- Cost: 2 turns, 5 minutes.
- Workaround: `lib/ai/providers.ts` maps every model id to the mock `chat-model` in test mode (one line, test-only), committed with the oracle, before the migration.
- Suggested fix: none for Putnami: a bug of the starting app. A migration tool's oracle guidance could say "check that the mocks really answer: read one whole stream".

## F4: `next dev` hangs compiling a route after an interrupted test run
- When: 2026-12-22T14:20Z (turn ~22)
- Category: environment
- What happened: after a Playwright run was cut by a timeout, a restarted `next dev --turbo` stayed on `○ Compiling /api/auth/guest ...` forever (requests hang, `/ping` answers).
- Cost: 4 turns, 12 minutes (most of it a 10-minute test run that hung).
- Workaround: kill every Next.js process and `rm -rf .next`.
- Suggested fix: none for Putnami; Next.js dev cache.

## F5: After the adoption, nothing lints the files left at the root
- When: 2026-12-22T14:50Z (turn ~60)
- Category: tooling
- What happened: `init --from next` moves `biome.jsonc` and the `lint-staged` config with the app's `package.json` into `apps/chatbot`. The root `.husky/pre-commit` still ran `pnpm exec lint-staged` at the root, where no config is left; once pointed at the app, lint-staged skips the root's `tests/` ("could not find any staged files matching configured tasks"). Running `ultracite fix -- ../../tests/...` from the app aborts with `fatal runtime error: stack overflow`.
- Cost: 2 turns, 3 minutes.
- Workaround: `.husky/pre-commit` runs `pnpm --dir apps/chatbot exec lint-staged` (the skill names this case); the root test files are formatted by the workspace's own `biome.json` from then on.
- Suggested fix: have the adoption rewrite the hook itself, and say that the suite at the root leaves the app's lint config.

## F6: `projects create` ends with a runtime error until `putnami install` runs
- When: 2026-12-22T15:01Z (turn ~70)
- Category: error-message
- What happened: `putnami projects create web --template typescript-web` printed `runtime.prepare_failed: ... workspace lock has no exact "bun" pin: run putnami install` and `web is not listed as a package manager member yet (workspace-sync failed); run putnami install`, then "Created project web".
- Cost: 1 turn, 1 minute.
- Workaround: `putnami install`.
- Suggested fix: run the install as part of `projects create` when the template adds the first TypeScript extension, or print one "next: putnami install" line instead of an error.

## F7: Each `migrate` lists the same unrelated left-by-hand line
- When: 2026-12-22T15:05Z (turn ~72)
- Category: tooling
- What happened: running `putnami next migrate --apply` on the 135 plan entries printed `apps/web/src/app/(auth)/auth.config.ts: reads NEXT_PUBLIC_BASE_PATH ...` in 134 of the 135 outputs, and the base-path line of a dozen other copied files in most of them: the "left by hand" list repeats every copied file's guided step, not those of the entry migrated.
- Cost: 1 turn, 2 minutes to dedupe the log (`sort | uniq -c`).
- Workaround: read the union of the outputs.
- Suggested fix: list each guided step once, under the run that copied the file; or a `putnami next plan --left` that prints the remaining guided steps of the whole project.

## F8: The `@types/react` pin goes in `pnpm-workspace.yaml`, not in the root `package.json`
- When: 2026-12-22T15:08Z (turn ~80)
- Category: doc
- What happened: tooling.md says to pin `@types/react` 19 "in the version pins of the root `package.json` that its package manager reads". A `pnpm.overrides` block in the root `package.json` changed nothing under pnpm 12; the type check kept failing on `@types/react@18.3.31` (`Type 'React.ReactNode' is not assignable ...`, `bigint`).
- Cost: 2 turns, 3 minutes.
- Workaround: `overrides:` in `pnpm-workspace.yaml`.
- Suggested fix: name the file per package manager (pnpm 10+: `pnpm-workspace.yaml` `overrides`), or have `migrate` write the pin.

## F9: `migrate` writes the navigation module but not the `pushState` patch the app needs
- When: 2026-12-22T15:12Z (turn ~85)
- Category: tooling
- What happened: the first oracle run on Putnami failed one test: after a chat starts, the app calls `window.history.pushState` to `/chat/<id>`; deleting that chat then calls `router.replace("/")`, which the router ignored, since it still believed it was on `/`. gaps.md and mapping.md describe the gap and the fix, but `migrate`, which wrote `src/lib/navigation.ts` and saw the app's three `history.pushState`/`replaceState` calls, did not apply it.
- Cost: 3 turns, 4 minutes.
- Workaround: in `src/lib/navigation.ts`, wrap `pushState` and `replaceState` so a call whose state carries no router `key` dispatches a `popstate` event, which the router listens to.
- Suggested fix: write that patch into `navigation.ts` when the app calls `history.pushState` or `replaceState`, until the router follows them.

## F10: The left-by-hand list does not see `putnami.react.public`
- When: 2026-12-22T15:16Z (turn ~95)
- Category: tooling
- What happened: after `NEXT_PUBLIC_BASE_PATH` was declared under `putnami.react.public` in `apps/web/conf/.env.yaml`, `putnami next migrate apps/chatbot/lib/db/migrate.ts` still listed every module that reads it as "declare each under putnami.react.public".
- Cost: none beyond reading.
- Workaround: none needed.
- Suggested fix: read the project's `conf/.env.yaml` and drop the guided steps it already settles.

## F11: A nested `biome.json` for the project fails under `putnami lint`
- When: 2026-12-22T15:18Z (turn ~100)
- Category: tooling
- What happened: the workspace's `biome.json` is stricter than the app's Ultracite config (63 `noSvgWithoutTitle` errors in `icons.tsx`, `noConsole`, ...). tooling.md says to keep the app's Biome config, re-rooted on `src/`. A project `biome.json` with `"root": false, "extends": "//"` made `putnami lint` fail with `Biome attempted to perform an operation on the registered project, but no project was registered. This is a bug in Biome.`; a standalone one with `"root": true` failed with `Biome couldn't find an ignore file in the following folder: apps/web`.
- Cost: 4 turns, 6 minutes.
- Workaround: a standalone `apps/web/biome.json` (the workspace's settings, the app's rule overrides and exclusions re-rooted on `src/`) with `vcs.root: "../.."`.
- Suggested fix: have `migrate` or `plan` port the app's Biome config into the project, with `vcs.root` set; or document the standalone form.

## F12: The chat answers faster on Putnami, and two timing races of the app show
- When: 2026-12-22T15:40Z (turn ~110)
- Category: convention
- What happened: on the compiled executable, about one full oracle run in three failed, and never the same way as on Next.js: (1) `shows stop button during generation` (existing suite): the mock answer streams in about 170 ms, and the stop button is gone before the check sees it; (2) `can select a different model` (existing suite): the app focuses the chat input 100 ms after mount; the page hydrates sooner than under `next dev`, so the model menu the test opens right away loses the focus and closes (`element is not stable`, then `element was detached from the DOM`). Reproduced outside the suite: 8 failures in 25 page loads.
- Cost: 12 turns, 30 minutes (most of the migration's debugging time; traces hid the race by slowing the browser).
- Workaround: (1) the test holds the mock answer back one second with `page.route` (it pins a duration; with the deletion test changed on Next.js, one of the two test changes after the oracle commit, MAPPING M10); (2) the app's autofocus now runs only when nothing else has the focus (0 failures in 25 loads, then 3 full runs and 228/228 repeated).
- Suggested fix: oracle.md could warn that a faster server exposes timing races the Next.js dev server hid, and suggest running the oracle against `next start` (production) before the move, where they would show first.

## F13: The page CSP blocks next-themes's inline script, and only the browser says so
- When: 2026-12-22T15:44Z (turn ~112)
- Category: tooling
- What happened: the plan listed next-themes's inline script with `sha256-<hash of its inline script>`; nothing failed, the theme script was just blocked. The hash came from the browser console of a Playwright trace: `Executing inline script violates the following Content Security Policy directive ... a hash ('sha256-eMuh8xiwcX72rRYNAGENurQBAcH7kLlAUQcoOri3BIo=')`.
- Cost: 1 turn, 2 minutes (found by chance while reading a trace).
- Workaround: the hash added to `script-src` in `main.ts`.
- Suggested fix: the plan could compute the hash (the script is deterministic for given props), or `putnami serve` could log CSP violations the browser reports.
