# Frictions, phase A (tooling run: `putnami init --from next`, `putnami next plan|migrate`)

Start: 2026-12-19 18:26 UTC. CLI: `putnami 0.7.2-20261219120029-c50acfb7f` (canary).

## F1: the pinned Playwright version has no browser in the container
- When: 2026-12-19 18:33 UTC (turn ~8)
- Category: environment
- What happened: `pnpm exec playwright test` failed on every test with
  `Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-1228/...`:
  the app pins `@playwright/test` 1.61, the container ships the browser of another version.
- Cost: 1 turn, 3 minutes
- Workaround: `playwright.config.ts` reads `PLAYWRIGHT_CHROMIUM_PATH` and passes it as
  `launchOptions.executablePath`; runs set it to `/opt/pw-browsers/chromium`.
- Suggested fix: none for Putnami; environment specific.

## F2: a Next.js dev server killed mid-run leaves a cache that hangs the next compile
- When: 2026-12-19 18:43 UTC (turn ~25)
- Category: environment
- What happened: after killing a Playwright run, the next `next dev` stayed on
  `○ Compiling /api/auth/guest ...` for minutes; every API test timed out.
- Cost: 3 turns, 12 minutes
- Workaround: `rm -rf .next` before starting the dev server.
- Suggested fix: none for Putnami (Next.js `turbopackFileSystemCacheForDev`).
