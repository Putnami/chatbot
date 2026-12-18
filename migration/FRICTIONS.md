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

