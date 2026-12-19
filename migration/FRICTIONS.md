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

## F3: `putnami init --from next` resolves the extension on `latest`, not on the CLI's canary channel
- When: 2026-12-19 19:05 UTC (turn ~45)
- Category: tooling
- What happened: after `putnami upgrade --global --channel canary`, `putnami init --from next`
  wrote the workspace files then failed:
  `✗ @putnami/next: download @putnami/next at latest for linux/amd64: HTTP 404 from
  https://put.putnami.dev/putnami/next/download?arch=amd64&channel=latest...`.
  The help says the default channel is "the channel the CLI was installed from"; the CLI was
  upgraded to canary but was first installed from latest. Rerunning `init --from next
  --channel canary` in the half-made workspace did not install it either:
  `no loaded extension provides next-adopt-root; extension @putnami/next is not installed`.
- Cost: 3 turns, 3 minutes
- Workaround: `putnami extensions install @putnami/next --channel canary`, then
  `putnami init --from next` again.
- Suggested fix: resolve on the channel of the running CLI binary (a canary build implies
  canary), and let `init --from next --channel canary` install a missing extension in a
  workspace it left half-made. The 404 hint could name `--channel canary`.

## F4: adoption moves `migration/` into the app, and runs `build` and `test` of a Next.js app at once
- When: 2026-12-19 19:10 UTC (turn ~50)
- Category: tooling
- What happened: `putnami init --from next --apply` moved every root entry but the lockfile
  into `apps/chatbot`, including the repository's `migration/` notes (not part of the app).
  Then `putnami build,test,lint` ran `next build` and the Playwright suite (which starts
  `next dev`) in parallel on the same `.next` folder: 12 tests failed and the build was
  cancelled. `putnami build` alone, then `putnami test` alone, both passed (62/62).
- Cost: 3 turns, 6 minutes
- Workaround: `git mv apps/chatbot/migration migration`; run the verbs one at a time.
- Suggested fix: move only what the Next.js app owns (what `package.json`, `next.config`,
  `tsconfig` and the app folders reach), or list the move and ask; give the delegated
  Next.js `test` job a dependency on `build`, or a separate dist dir, so they do not share
  `.next`.
