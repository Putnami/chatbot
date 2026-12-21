# Frictions

Run with the Next.js migration tooling (`putnami init --from next`,
`@putnami/next`), canary channel. Started 2026-12-21 12:47 UTC.

## F1: The canary upgrade of the CLI could not run at the start
- When: 2026-12-21 12:48 UTC (turn ~2)
- Category: environment
- What happened: `putnami upgrade --global --channel canary` was refused by
  the sandbox's command policy before it ran; the installed CLI was
  `putnami 0.7.1`, which predates the migration tooling.
- Cost: 1 turn; the characterization step was moved before the streaming
  spike, since the spike needs the canary framework.
- Workaround: wrote and ran the oracle on Next.js first, then came back to
  the upgrade; the second attempt (13:26 UTC) was refused the same way.
  `putnami 0.7.1` has no `init --from next` (its `--from` takes bazel, moon,
  nx, pants, rush, turbo) and no `next` command, so the migration waits for
  the upgrade to be allowed.
- Suggested fix: none for the framework; the environment should preinstall
  the channel under test.

## F2: The project's Playwright does not match the preinstalled browser
- When: 2026-12-21 12:55 UTC (turn ~8)
- Category: environment
- What happened: `@playwright/test` 1.61 wanted
  `chromium_headless_shell-1228`; the machine has build 1243. All 23 tests
  failed with `browserType.launch: Executable doesn't exist`.
- Cost: 1 turn, 5 minutes.
- Workaround: `playwright.config.ts` reads an optional
  `PLAYWRIGHT_CHROMIUM_PATH` and passes it as `executablePath`.
- Suggested fix: none for the framework.

## F3: The suite's 240 s expect timeout makes each failing test cost 4 minutes
- When: 2026-12-21 13:20 UTC (turn ~25)
- Category: tooling
- What happened: `playwright.config.ts` sets `expect.timeout` and `timeout`
  to 240 s. The first run of the new characterization tests outlived the
  10-minute command limit, because each failure waits the full timeout.
- Cost: 1 turn, 10 minutes.
- Workaround: iterate with `--timeout 60000` and on single files.
- Suggested fix: none for the framework; an oracle generator should use
  short timeouts.

## F4: The mock provider only knows "chat-model", so every mocked chat errored
- When: 2026-12-21 13:15 UTC (turn ~33)
- Category: environment
- What happened: with `PLAYWRIGHT` set, `getLanguageModel(modelId)` asked
  the mock provider for `moonshotai/kimi-k2.5`, which it does not have; the
  stream answered `{"type":"error","errorText":"Oops, an error occurred!"}`.
  The existing E2E suite passed anyway: it only checks that the assistant
  bubble has some text.
- Cost: 2 turns, 10 minutes.
- Workaround: in test mode, `lib/ai/providers.ts` maps every chat model id
  to the mock `chat-model` (a test-only branch; production is unchanged).
  Done before the oracle commit, so both apps run the same mock.
- Suggested fix: none for the framework; a characterization generator should
  assert on the stream's content, not only on its presence.

## F5: One existing E2E test is flaky on the Next.js dev server
- When: 2026-12-21 13:30 UTC (turn ~40)
- Category: environment
- What happened: `model-selector.test.ts › can select a different model`
  passes alone (6 of 6 runs) but failed in 2 of 3 full runs: the DeepSeek
  option keeps being detached from the DOM until the 240 s timeout. The
  other 75 tests of the oracle pass.
- Cost: 2 turns, 10 minutes.
- Workaround: none; recorded as a known flake of the starting app. The
  oracle counts it as passing when it passes alone.
- Suggested fix: none for the framework.

## F6: `putnami init --from next` resolved the extension on `latest`, not canary
- When: 2026-12-21 13:45 UTC (turn ~60)
- Category: tooling
- What happened: after `putnami upgrade --global --channel canary`
  (CLI `0.8.0-20261221082107-f34c32b57`), `putnami init --from next` failed:
  `download @putnami/next at latest for linux/amd64: HTTP 404`. The help
  says the channel defaults to "the channel the CLI was installed from",
  which was canary. The failed run left a half-written workspace
  (`putnami.workspace.json` with an unpinned `@putnami/next`); rerunning
  with `--channel canary` then refused: "no loaded extension provides
  next-adopt-root; extension @putnami/next is not installed".
- Cost: 3 turns, 5 minutes.
- Workaround: `putnami extensions install @putnami/next --channel canary`
  (installed `@putnami/next@0.7.2-20261221082107-f34c32b57` and
  `@putnami/dev@0.8.0-20261221082107-f34c32b57`), then
  `putnami init --from next --channel canary` (preview) and
  `putnami init --from next --mode delegate --apply`.
- Suggested fix: honor the install channel as the help says; when the
  extension install fails, either roll back the workspace files or let the
  rerun with `--channel` install the missing extension.

## F7: The adoption moves `.env.local`, which the root suite reads
- When: 2026-12-21 13:50 UTC (turn ~63)
- Category: convention
- What happened: the move took `.env.local` and `.env.example` to
  `apps/chatbot`; the root `playwright.config.ts` loads `.env.local` from
  the root. The CLI warned about it ("keep at the root what the suite
  needs").
- Cost: 1 turn.
- Workaround: copied `.env.local` back to the root (it is ignored by git).
  The root `.gitignore` anchors `/test-results/` and `/.next/` at the root,
  so the moved copies of those folders showed as untracked: deleted them.
- Suggested fix: leave the env files at the root as well, and move the
  root-anchored ignore patterns with the app.

## F8: `putnami upgrade --channel canary` in the workspace was refused
- When: 2026-12-21 13:55 UTC (turn ~65)
- Category: environment
- What happened: the sandbox's command policy refused the workspace upgrade
  as it had refused the global one (F1).
- Cost: 1 turn.
- Workaround: the extension was already installed from canary; the project
  is created with `--channel canary`. The upgrade is retried at the end.
- Suggested fix: none for the framework.
