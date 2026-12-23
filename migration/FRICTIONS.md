# Frictions

Run: phase A with the Next.js migration tooling (`putnami init --from next`,
`putnami next plan`, `putnami next migrate`), CLI on the canary channel.
Start: 11:29 UTC, 2026-12-23.

## F1: The pinned Playwright does not find the pre-installed browser
- When: 11:33 UTC (turn ~8)
- Category: environment
- What happened: `pnpm exec playwright test` failed all 23 tests with
  "Executable doesn't exist ... run playwright install": the project pins
  `@playwright/test` 1.61.1, whose browser revision is not the one installed
  in `/opt/pw-browsers`.
- Cost: 1 turn, 2 minutes
- Workaround: `playwright.config.ts` reads an optional
  `PLAYWRIGHT_CHROMIUM_PATH` and passes it as `launchOptions.executablePath`;
  runs set it to `/opt/pw-browsers/chromium`.
- Suggested fix: none for Putnami; environment-specific.

## F2: In test mode the mock provider only knows the model id `chat-model`
- When: 11:42 UTC (turn ~22)
- Category: environment
- What happened: with `PLAYWRIGHT` set, `getLanguageModel(modelId)` asked the
  mock `customProvider` for the real model id (`moonshotai/kimi-k2.5`), which
  it does not hold, so every chat stream was
  `{"type":"error","errorText":"Oops, an error occurred!"}`. The existing E2E
  suite did not notice: it only checks that the assistant message has text,
  and the error text counts.
- Cost: 3 turns, 6 minutes
- Workaround: in test mode `getLanguageModel` returns the mock `chat-model`
  for any id (`lib/ai/providers.ts`, test-only branch), committed with the
  oracle, before any migration change.
- Suggested fix: none for Putnami; an upstream bug of the app's test setup.

## F3: Characterization on a dev server is slow and timing-sensitive
- When: 11:40 UTC (turn ~18)
- Category: environment
- What happened: under `next dev` the first hit of each route compiles it;
  with two workers, UI assertions with 15 s timeouts failed (the sidebar
  still showed "Guest", the assistant message still "Waiting..."), and the
  whole contract suite took 5.4 minutes on its first run, 1.3 minutes warm.
- Cost: 2 turns, 8 minutes
- Workaround: 60 s timeouts on UI assertions that wait for the server.
- Suggested fix: none for Putnami.
