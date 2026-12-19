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

## F5: creating the target project: the TypeScript extension is missing, then installing it drops `@putnami/next`
- When: 2026-12-19 19:14 UTC (turn ~58)
- Category: tooling
- What happened: step 3 of the skill, `putnami projects create web --template typescript-web
  --path apps/web --channel canary`, failed with `no loaded extension provides project-setup;
  extension @putnami/typescript is not installed` (after creating `apps/web`). The skill says
  "Its extension installs the Bun the next two commands run with", but nothing installed it.
  `putnami extensions install @putnami/typescript --channel canary` then rewrote
  `putnami.workspace.json` with `@putnami/typescript` *instead of* `@putnami/next`, and the next
  `putnami install` failed: `putnami.workspace.json declares no extension @putnami/next; add it
  to extensions before opting into its agent content`.
- Cost: 4 turns, 5 minutes
- Workaround: `--force` on the create, then put both extensions back in
  `putnami.workspace.json` by hand, then `putnami install`.
- Suggested fix: `projects create --template typescript-web` installs the template's extension;
  `extensions install` adds to the map instead of replacing it.

## F6: `putnami upgrade --channel canary` cannot move the npm packages: no `canary` dist-tag
- When: 2026-12-19 19:16 UTC (turn ~60)
- Category: tooling
- What happened: the catalog written by `putnami install` pins `@putnami/*` to `latest`
  (0.7.1). `putnami upgrade --channel canary` in the workspace failed its dependencies phase:
  `dist-tag "canary" for @putnami/web: no dist-tag with that name (registry registry.npmjs.org)`.
  The CLI and the extensions run 0.7.2 canary; the framework packages the app imports are 0.7.1.
- Cost: 1 turn, 2 minutes
- Workaround: none; run with the 0.7.1 packages and record it.
- Suggested fix: publish the canary packages under a `canary` dist-tag, or make the upgrade
  phase a warning that names the versions kept, not a failure.

## F7: the skill and the codemods describe 0.7.2 packages, the workspace runs 0.7.1
- When: 2026-12-19 19:18 UTC (turn ~110)
- Category: tooling
- What happened: two consequences of F6. (1) `putnami next migrate` turned `next/script` into
  `import { Script } from "@putnami/web"`, which `@putnami/web` 0.7.1 does not export.
  (2) auth.md says "any secret of 32 characters or more is accepted as is" for
  `session.cookieSecret: ${AUTH_SECRET}`; 0.7.1 answers every session request with 500:
  `Invalid session cookieSecret for aes-256-gcm: expected a 64-character hex string (32 bytes),
  received 43 characters`.
- Cost: 2 turns, 5 minutes
- Workaround: pyodide loaded from an effect instead of `Script`; `AUTH_SECRET` set to a
  64-character hex string for the Putnami runs.
- Suggested fix: the extension should check the version of the framework packages the project
  resolves and either pin the catalog to its own channel or emit 0.7.1-compatible code.

## F8: route group layouts all mount on `/`
- When: 2026-12-19 19:20 UTC (turn ~115)
- Category: missing-feature
- What happened: with `src/app/layout.tsx`, `(auth)/layout.tsx` and `(chat)/layout.tsx`, the
  generated client registers `.reactLayout('/', ...)` three times; the chat layout's
  `Tooltip` rendered outside the root layout's `TooltipProvider` and every page answered 500
  (`` `Tooltip` must be used within `TooltipProvider` ``). pages.md says group layouts "nest in
  the root layout and wrap only the group's pages, as in Next.js": not in 0.7.1.
- Cost: 2 turns, 6 minutes
- Workaround: the group layouts became components (`AuthLayout`, `ChatLayout`); the root layout
  picks one from the path. The (chat) layout loader merged into the root layout loader.
- Suggested fix: ship group-layout nesting (or have `plan` list group layouts under "No
  counterpart" for releases without it).

## F9: endpoints answer a returned `Response` as `{}`
- When: 2026-12-19 19:19 UTC (turn ~118)
- Category: missing-feature
- What happened: every migrated route handler returns a Fetch `Response`; 0.7.1 serialized it
  as JSON: `POST /api/chat` answered `200 application/json {}`. Wrapping it in `HttpResponse`
  with `headers: response.headers` streamed the body but silently dropped every header
  (`text/plain` instead of `text/event-stream`).
- Cost: 3 turns, 6 minutes
- Workaround: `toHttpResponse()` (M1), headers passed as a plain object.
- Suggested fix: send a returned `Response` as is (the extension's mapping already assumes it);
  accept a `Headers` instance in `HttpResponse`'s init.

## F10: file storage: `url()` answers a filesystem path, and the public read route misses
- When: 2026-12-19 19:23 UTC (turn ~125)
- Category: missing-feature
- What happened: with `storage: { backend: file }`, `storage("files").url(key)` returned
  `/home/user/chatbot/apps/web/.data/storage/files/<key>` (services.md: "a same-origin path
  under `/_storage/`"). `GET /_storage/files/<key>` on a public bucket fell through to the
  pages' 404: the storage server parses the path as `["", "_storage", "files", ...]` and takes
  `_storage` for the bucket.
- Cost: 3 turns, 8 minutes
- Workaround: `GET /api/files/blob/:id/:name` reads the object with `storage("files").get()`;
  the upload answers that absolute URL.
- Suggested fix: make the file backend's `url()` answer `/_storage/<bucket>/<key>` and parse the
  bucket from the segment after `_storage`.

## F11: hydration starts after the `load` event, so early clicks are lost
- When: 2026-12-19 19:26 UTC (turn ~130)
- Category: missing-feature
- What happened: 3 E2E tests and 1 characterization test that act right after `page.goto()`
  failed (model selector never opened, file input change lost, stop button never shown).
  Measured: `load` at 50–160 ms, React root attached at 160–450 ms: the generated client loads
  each route module through `import()`, which does not delay `load`, and calls `hydrateRoot`
  after. Next.js hydrated in time for the same tests.
- Cost: 4 turns, 10 minutes
- Workaround: the root layout wraps the page in `<fieldset disabled={!hydrated}>` (display:
  contents), so controls are disabled until the first client effect; Playwright waits for them
  to be enabled. Users cannot act before hydration anyway.
- Suggested fix: modulepreload the route modules of the current URL and hydrate before `load`,
  or attach the root first (React then hydrates synchronously on the first discrete event).

## F12: `react({ securityHeaders })` takes only a boolean in 0.7.1
- When: 2026-12-19 19:27 UTC (turn ~131)
- Category: doc
- What happened: services.md says "Set the page policy with `react({ securityHeaders: {
  contentSecurityPolicy } })`"; in 0.7.1 the option is a boolean. The default CSP blocked
  KaTeX's `data:` fonts, the models.dev logos and pyodide from jsDelivr.
- Cost: 1 turn, 4 minutes
- Workaround: `react({ securityHeaders: false })` and `securityHeaders({ contentSecurityPolicy })`
  of `@putnami/application`, which still adds the page nonce to `script-src`.
- Suggested fix: same as F7: match the skill to the resolved package version.

## F13: modules no route imports are left behind without a word
- When: 2026-12-19 19:40 UTC (turn ~170)
- Category: tooling
- What happened: `migrate` copies the modules each ported entry imports. Six files of the app
  that nothing imports (`components/ai-elements/conversation.tsx`,
  `components/chat/artifact-messages.tsx`, `sidebar-toggle.tsx`, `sign-out-form.tsx`,
  `lib/editor/react-renderer.tsx`, `lib/ai/models.test.ts`) were never copied, and went with
  `apps/chatbot`. `instrumentation.ts`, `lib/db/migrate.ts` and `public/` (no import either) were
  missing from the plan too; the plan listed the oracle's helpers under `tests/` as shared modules
  to port into `apps/web/src/tests/`.
- Cost: 2 turns, 5 minutes (finding them in the reuse count; the dead code was deleted on purpose)
- Workaround: moved `migrate.ts`, the migrations and `public/` by hand; checked the six were unused.
- Suggested fix: list in the plan every file of the app that no entry reaches (dead code, build
  scripts, framework files such as `instrumentation.ts`, `public/`), and leave test folders out.

## F14: `putnami lint` fixes formatting but not import order, and rewrites ignored files
- When: 2026-12-19 19:47 UTC (turn ~180)
- Category: tooling
- What happened: after `putnami lint --projects web` "rewrote 34 files", `putnami lint --no-fix`
  still failed on `Sort these imports` in the 10 migrated route files; the fix pass had also
  reformatted `apps/web/.data/storage/**.meta.json`, which `.gitignore` lists. A first run failed
  on `Could not resolve ultracite/biome/core` (the app's Biome preset lived in the deleted Next.js
  app's devDependencies) then on `Biome couldn't find an ignore file` until the project config
  said `"root": false`.
- Cost: 4 turns, 8 minutes
- Workaround: `ultracite` added to the project's devDependencies, `"root": false`, then
  `biome check --write src test` once.
- Suggested fix: apply the assist actions (organize imports) in fix mode, honor the VCS ignore
  file, and have `migrate`'s codemods emit sorted imports.
