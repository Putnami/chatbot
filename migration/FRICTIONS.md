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

## F9: `migrate` pulls in almost the whole app on the first route
- When: 2026-12-21 13:49 UTC (turn ~75)
- Category: tooling
- What happened: `putnami next migrate /api/chat` copied 70 modules (UI
  components included), since the route imports the artifact tools, which
  import client components. That is correct by the import graph, and it
  made route-by-route porting moot: the next 16 commands copied little.
- Cost: none; it saved time.
- Workaround: ported every entry in one pass, without the bridge middleware.
- Suggested fix: say in the plan which entry pulls the most modules, so the
  order can be chosen knowingly.

## F10: The default page CSP stopped hydration without a word in the plan
- When: 2026-12-21 13:57 UTC (turn ~105)
- Category: missing-feature
- What happened: the first page rendered on the server, but the UI tests
  timed out: the browser console showed `process is not defined` (F11) and
  CSP refusals for `https://models.dev` images, KaTeX's `data:` fonts and
  next-themes' inline script. The plan and the migrate output do not list
  hosts or inline scripts the app loads.
- Cost: 2 turns, 4 minutes (found by a Playwright console probe).
- Workaround: M13.
- Suggested fix: `next plan` could list external image, script and font
  hosts found in the code (`<img src="https://...">`, `next.config`
  `images.remotePatterns`, `next/script` srcs) and the libraries known to
  inject inline scripts, with a suggested policy.

## F11: `migrate` guards `process.env` only in `"use client"` modules
- When: 2026-12-21 13:58 UTC (turn ~107)
- Category: tooling
- What happened: `lib/constants.ts` and `lib/ai/models.ts` are shared, not
  `"use client"`, yet the client bundle imports them; their
  `process.env.PLAYWRIGHT` and `process.env.IS_DEMO` threw in the browser.
  The serve log printed a precise warning with the file, line and fix.
- Cost: 1 turn.
- Workaround: `typeof process` guards.
- Suggested fix: guard every module the client bundle reaches, or print the
  serve warning in `migrate`'s "Left by hand".

## F12: A 503 once while getting a guest session under `putnami serve`
- When: 2026-12-21 14:00 UTC (turn ~111)
- Category: tooling
- What happened: one test of 76 got a 503 on `GET /`; the rerun passed
  76/76. The serve log shows watch restarts after edits; the 503 is most
  likely a request during one.
- Cost: 1 turn.
- Workaround: rerun; the final verdict uses the production executable.
- Suggested fix: queue requests during a watch restart instead of a 503.

## F13: `putnami extensions remove @putnami/next` leaves the app's include and the skill
- When: 2026-12-21 14:03 UTC (turn ~120)
- Category: tooling
- What happened: after deleting `apps/chatbot` and removing the extension,
  `putnami.workspace.json` still listed `"includes": ["apps/chatbot",
  "apps/web"]`, every command warned `1 provider(s) recorded in
  workspace-index.json did not resolve for this run (@putnami/next)`, and
  `.agents/skills/migrate-from-next` and `.claude/skills/migrate-from-next`
  stayed.
- Cost: 2 turns.
- Workaround: removed the include and the two skill folders by hand. The
  index warning stayed on every later command.
- Suggested fix: removing the extension should drop the includes it added,
  its agent content and its index entries.

## F14: A module `migrate` wrote fails the app's lint
- When: 2026-12-21 14:04 UTC (turn ~124)
- Category: tooling
- What happened: `putnami lint` failed on `src/lib/fetch-cache.ts`, which
  the `fetch` codemod wrote: `This callback passed to forEach() iterable
  method should not return a value` (Ultracite's rules, the app's config).
- Cost: 1 turn.
- Workaround: braces around the callback body.
- Suggested fix: write the module in a form common lint presets accept.

## F15: The faster hydration surfaces an app race: autofocus closes the model popover
- When: 2026-12-21 14:12 UTC (turn ~135)
- Category: convention
- What happened: on the production executable, `model-selector.test.ts ›
  can select a different model` failed in 2 of 3 full runs and 2 of 5 runs
  alone: the popover opened, then closed when the input's 100 ms autofocus
  timer moved the focus. The same test was flaky on Next.js (F5).
- Cost: 4 turns, 8 minutes.
- Workaround: M17.
- Suggested fix: none in the framework; the migration guide could warn that
  timers racing early clicks show up more often after the move.

## F16: The stop-button test pinned the server's speed
- When: 2026-12-21 14:20 UTC (turn ~142)
- Category: convention
- What happened: `api.test.ts › shows stop button during generation` failed
  1 run in 3 (5 of 20 repeats) on the production executable: the mock's
  reply ends in ~70 ms, before the assertion sees the button.
- Cost: 2 turns, 4 minutes.
- Workaround: M18, the one oracle change.
- Suggested fix: an oracle generator should hold streaming requests in UI
  tests that assert on in-flight states.
