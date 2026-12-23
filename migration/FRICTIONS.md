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

## F4: `init --from next` resolves the extension on `latest`, not the CLI's channel
- When: 11:50 UTC (turn ~40)
- Category: tooling
- What happened: after `putnami upgrade --global --channel canary`, plain
  `putnami init --from next` failed: "download @putnami/next at latest for
  linux/amd64: HTTP 404 ... the registry serves no archive at this pin".
  The help says the channel defaults to "PUTNAMI_CHANNEL, then the channel
  the CLI was installed from, then latest"; the CLI was upgraded from canary,
  yet init used latest. It rolled back cleanly.
- Cost: 1 turn, 1 minute
- Workaround: `putnami init --from next --channel canary`.
- Suggested fix: remember the channel of `upgrade --global --channel`, or
  say in the 404 that `@putnami/next` exists on canary only and suggest
  `--channel canary`.

## F5: The adoption moved build and test outputs into the app (minor)
- When: 11:51 UTC (turn ~42)
- Category: tooling
- What happened: the move to `apps/chatbot` listed and moved `.next` and
  `test-results` (outputs of the previous runs) with the app. `.next/` is
  ignored anywhere, but the root `.gitignore` anchors `/test-results/`, so
  `apps/chatbot/test-results` would have shown as untracked; the adoption
  wrote `apps/chatbot/.gitignore` re-anchoring those patterns, which covers
  it (seen after deleting the folder).
- Cost: 1 turn, 1 minute
- Workaround: deleted `apps/chatbot/test-results`.
- Suggested fix: leave ignored outputs (`.next`, `test-results`,
  `playwright-report`) at the root, or delete them, rather than moving them.

## F6: The auth characterization was flaky on Next.js itself
- When: 11:56 UTC (turn ~46)
- Category: environment
- What happened: after the adoption, a full run failed "register, sign
  out, then log back in"; repeated runs failed the auth tests 2 to 4 times
  out of 9 to 12, on the unchanged Next.js app. Two causes: a form submitted
  before hydration is posted as a plain HTML form (the server action never
  runs), and after a successful sign-up the sidebar keeps the stale client
  session ("Guest") until the next page load.
- Cost: 6 turns, 15 minutes
- Workaround: the tests wait for `networkidle` before submitting and check
  the signed-in state on the next page load (oracle fix commit, logged in
  `MAPPING.md`). 12/12 green after.
- Suggested fix: the skill's oracle reference says "run it twice on
  Next.js"; it could also say "with `--repeat-each` on the auth and form
  tests", which is where hydration races show.

## F7: The Next.js production build cannot serve the oracle over http
- When: 12:03 UTC (turn ~50)
- Category: environment
- What happened: the skill says to run the oracle against `next start`.
  Under `NODE_ENV=production` the app reads the session with
  `secureCookie: true` (the `__Secure-` cookie name) while Auth.js sets the
  plain name over http: every page answered `ERR_TOO_MANY_REDIRECTS`.
- Cost: 2 turns, 6 minutes (one production build)
- Workaround: the Next.js baseline stays `next dev`; the Putnami app is
  checked in both dev and production modes.
- Suggested fix: the oracle reference could warn that an app which keys its
  cookies on `NODE_ENV` may need HTTPS (or its auth URL) under `next start`.

## F8: `migrate` copies the next-auth module unchanged, then lists it as left by hand
- When: 12:13 UTC (turn ~75)
- Category: tooling
- What happened: the first route ported (`/api/history`) copied
  `app/(auth)/auth.ts` and `auth.config.ts` (`NextAuth(...)`) into the
  project as they were; the import sites were not rewritten to a session
  module. The plan's "auth" rows say `auth.md` (a rewrite), but nothing
  wrote `src/lib/auth/`.
- Cost: 4 turns, 10 minutes (writing `src/lib/auth/index.ts`,
  `client.tsx`, the session and sign-out endpoints, the guest route, and
  re-pointing 20 imports by `sed`)
- Workaround: wrote the module by hand from `auth.md`, deleted the copies,
  and recorded them with `putnami next plan --ported`.
- Suggested fix: generate the skeleton `auth.md` describes (`auth()`,
  `signInUser`, `signOut`, `verifyCredentials` with the bodies of the
  credentials providers, the client provider, the two endpoints) and
  rewrite the imports of `next-auth` and of the module that calls
  `NextAuth(...)`; that is mechanical for a JWT session with credentials.

## F9: Server actions are left entirely by hand
- When: 12:15 UTC (turn ~78)
- Category: tooling
- What happened: `migrate` copies the three `"use server"` modules unchanged
  and lists "port its functions as endpoints". The rule in `mapping.md` is
  mechanical (one POST endpoint per export under `src/api/actions/`, a
  client module of the same names that posts the `FormData` or a JSON
  array of the arguments).
- Cost: 2 turns, 8 minutes (6 endpoints, 3 client modules)
- Workaround: wrote them by hand following the rule.
- Suggested fix: a codemod for the plain cases (exported async functions
  whose arguments and results are JSON, or a trailing `FormData`), leaving
  `signIn`/`redirect` bodies as the only guided part.

## F10: Root layout and the layout with server reads stay by hand
- When: 12:16 UTC (turn ~80)
- Category: tooling
- What happened: the root layout (`<html>`, `next/font`, `metadata`,
  `viewport`, inline `<script>`, `SessionProvider`) and the `(chat)` layout
  (`auth()` and `cookies()` in an async component) were copied with only
  the `layout().render()` wrapper; `next/headers` stayed imported.
- Cost: 2 turns, 8 minutes
- Workaround: wrote `layout.loader.ts` for the root (session) and `(chat)`
  (session and the `sidebar_state` cookie), rendered `<Lang>`, `<Title>`,
  `<Meta>` and the theme-color script with `<Script>`, dropped the Geist
  fonts (no CSS rule reads their variables), and added an `(auth)`
  `layout.loader.ts` that redirects a signed-in user, as the middleware
  reference advises for revalidations.
- Suggested fix: move the `auth()`/`cookies()` reads of an async layout
  component to `layout.loader.ts` mechanically when they are at its top.

## F11: The strict TypeScript flags fail on 50 lines of moved code
- When: 12:17 UTC (turn ~84)
- Category: convention
- What happened: the first `putnami build --projects web` failed on
  `noPropertyAccessFromIndexSignature` (every `process.env.X`),
  `noImplicitReturns`, and React 18 `RefObject` types; `tooling.md`
  predicts it.
- Cost: 3 turns, 5 minutes
- Workaround: as `tooling.md` says: the four flags off in
  `apps/web/tsconfig.json`, `allowJs` on, `@types/react` 19 pinned in
  `pnpm-workspace.yaml` `overrides`; three casts for `RefObject` and the
  Bun `fetch` type.
- Suggested fix: `migrate` could write those flags into the project's
  `tsconfig.json` with its first move, since it knows the code came from
  Next.js defaults.

## F12: `networkidle` never comes under `putnami serve`
- When: 12:30 UTC (turn ~92)
- Category: tooling
- What happened: the first oracle run against `putnami serve web` took
  8.5 minutes and failed the 4 tests that wait for `networkidle`: the dev
  server keeps `/_putnami/serve/events` (server-sent events) open on every
  page.
- Cost: 3 turns, 12 minutes (most of it the run waiting on timeouts)
- Workaround: ran the oracle against the compiled production executable
  (38 s, no such connection).
- Suggested fix: the oracle reference could say that the dev server holds
  an event stream open, so a suite that waits for `networkidle` must run
  against the executable.

## F13: next-themes' inline scripts are refused by the default CSP
- When: 12:32 UTC (turn ~95)
- Category: doc
- What happened: the plan said so ("allow it by the hash the refusal
  prints"); the browser console printed two hashes, one per inline script
  next-themes injects.
- Cost: 1 turn, 3 minutes
- Workaround: both hashes in `script-src` of the page policy in `main.ts`.
- Suggested fix: none; the plan predicted it. It could print the hash
  itself for known packages at a known version.

## F14: A test pinned the time to the first byte of the chat answer
- When: 12:36 UTC (turn ~100)
- Category: convention
- What happened: "shows stop button during generation" failed 2 to 8 times
  out of 8 against the executable. The stop button renders only while
  `useChat` is `submitted`, i.e. until the first byte of the answer; the
  Next.js dev server took long enough, the Putnami executable answers in
  about 100 ms. I first chased two wrong causes (a slower mock, a
  stream-resume race, a Suspense boundary) before reading the condition.
- Cost: 8 turns, 14 minutes
- Workaround: the test holds `/api/chat` back 1.5 s with `page.route`
  before it continues (logged in `MAPPING.md` as the one change of that
  test). App code unchanged.
- Suggested fix: the oracle reference already warns of this class of
  race; it could name "a UI state that lasts until the first byte".

## F15: The project's lint and test fail after the move until configured
- When: 12:45 UTC (turn ~110)
- Category: tooling
- What happened: `putnami lint,test,build` failed on the lint of the app's
  `biome.jsonc` (carried by `--rest`, with the `ultracite/biome/next`
  preset and paths rooted at the app's root: 300 diagnostics, mostly
  formatting), and on `putnami test`, which fails with zero tests: the
  template's tests were deleted as the skill says, and the app's only
  `*.test.ts` (`lib/ai/models.test.ts`) is a mock module no test imports.
- Cost: 4 turns, 6 minutes
- Workaround: re-rooted the Biome config on `src/`, dropped the Next preset,
  excluded `schema/`, `infra/`, `.gen`; `putnami lint --projects web`
  fixed the formatting; four rule violations in code `migrate` wrote
  (`src/lib/navigation.ts`: method signatures, `void`) and in my auth module
  (`useSession` read as a React hook) fixed by hand. Deleted the dead
  mock module and wrote `test/app.test.ts` (4 tests through
  `createTestApp`: `/ping`, the middleware redirects, the session endpoint).
- Suggested fix: `--rest` could re-root the Biome `includes` and drop the
  Next preset as `tooling.md` asks; the code `migrate` writes
  (`navigation.ts`) should pass the app's own lint rules, or carry its
  own ignore comments.

## F16: Removing the extension also removes the skill being followed
- When: 12:47 UTC (turn ~112)
- Category: doc
- What happened: `putnami extensions remove @putnami/next` (the last step
  of the skill) deleted `.agents/skills/migrate-from-next/` and the plan's
  tool. The skill's own "then `putnami lint,test,build --impacted`" and
  the report still needed its references.
- Cost: none (already read)
- Workaround: none needed.
- Suggested fix: say in the skill that the step removes it, or keep the
  skill until the user removes it.
