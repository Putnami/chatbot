# Frictions, phase A (canary run 2)

Start: 2026-12-18 16:37 UTC. CLI: `putnami 0.7.2-20261218162135-a9356ad1d` (canary),
upgraded from 0.7.1 with `putnami upgrade --global --channel canary`.

## F1: Playwright of the app does not match the sandbox's Chromium build
- When: 2026-12-18 16:45 UTC (turn ~12)
- Category: environment
- What happened: `pnpm exec playwright test` failed 23/23 with `browserType.launch: Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-1228/...`. The app pins `@playwright/test` 1.61.1 (browser build 1228); the sandbox ships build 1243.
- Cost: 1 turn, 2 minutes.
- Workaround: `playwright.config.ts` reads `PW_CHROMIUM_PATH` into `launchOptions.executablePath` (set to `/opt/pw-browsers/chromium`). The same change makes the web server command configurable (`E2E_SERVER_COMMAND`) so the oracle can run unchanged against the migrated app.
- Suggested fix: none for Putnami; not a framework issue.

