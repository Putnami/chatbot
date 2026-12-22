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
