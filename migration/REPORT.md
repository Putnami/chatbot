# Report, phase A (canary run 2): the chatbot from Next.js to Putnami TypeScript

The Vercel AI chatbot runs on Putnami TypeScript as the project
`apps/chatbot` of a Putnami workspace that keeps pnpm. The whole oracle
passes, unchanged since the oracle commit, against the Putnami dev server and
against the compiled production executable; `putnami lint,test,build --all`
passes; no `package.json` lists `next`, `next-auth`, `@vercel/*` or `botid`,
and no file imports them.

Versions, as `putnami upgrade --global --channel canary` and then
`putnami upgrade --channel canary` in the workspace left them:

| Piece | Version |
|---|---|
| `putnami` CLI | `0.7.2-20261218162135-a9356ad1d` |
| Extension `@putnami/typescript` | `0.7.2-20261218165805-ea16836d9` |
| Extension `@putnami/dev` | `0.7.2-20261218162135-a9356ad1d` |
| Template `typescript-web` | `0.7.2-20261218162135-a9356ad1d` |
| `@putnami/application`, `runtime`, `web`, `storage` (pnpm catalog) | `0.7.2-20261218165805-ea16836d9` |
| Bun toolchain (`putnami.lock.json`) | 1.4.5 |

## Results

| Check | Result |
|---|---|
| Existing E2E suite (`tests/e2e/{api,auth,chat,model-selector}.test.ts`) | 23 passed, 0 failed, 0 skipped |
| Characterization tests (`tests/e2e/contract-{session,api,upload,ui}.test.ts`) | 54 passed, 0 failed, 0 skipped |
| Whole oracle, Putnami dev server (`putnami serve chatbot --port 3000`) | 77/77, three full runs (one started by Playwright with its default `pnpm dev`) |
| Whole oracle, production executable | 77/77 in two full runs after the fixes of F8 and F9; the run before them failed 1 (F9). `model-selector` and the UI contract tests, four times each: 80/80 |
| `putnami lint,test,build --all` | 13 tasks succeeded; 2 unit tests passed |
| `putnami build --projects chatbot --types --compile` | `serve.bundled-linux-x64`, 167 MB |
| `next`, `next-auth`, `@vercel/*`, `botid` in `package.json` files or imports | none (`@vercel/oidc` and `@vercel/postgres` stay in the lockfile as transitive dependencies of `@ai-sdk/gateway` and `drizzle-orm`, as before the migration) |

To run the oracle:

```bash
# PostgreSQL 16, and AUTH_SECRET and POSTGRES_URL in .env.local
putnami install
PLAYWRIGHT=True PW_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm exec playwright test
# against the production executable instead of the dev server:
pnpm build && (pnpm start &) && E2E_SERVER_COMMAND=true PLAYWRIGHT=True pnpm exec playwright test
```

## Timeline (UTC, 18 December 2026)

| Event | Time |
|---|---|
| Start | 16:37 |
| Spike result: an endpoint serves the UI message stream to `useChat` | 16:40 (commit 16:40) |
| Existing suite green on Next.js (23/23) | 16:38 |
| Oracle green on Next.js (77/77) | 17:07 (commit 17:09) |
| First page served by Putnami (`/` 200 with a guest session) | 17:19 (commit 17:20) |
| Chat streaming in Putnami, in the browser | 17:21 (the first oracle run on Putnami, 77/77) |
| Oracle fully green on Putnami (77/77) | dev server 17:21; production executable 17:32 (after F8, F9), final runs 17:37 (commit 17:37) |
| `putnami lint,test,build --all` green | 17:36 |
| End | 17:42 |

About 1 h 05: 32 minutes to the oracle commit (spike included), 28 minutes
from the oracle commit to an oracle green on the production executable (12 to
the first green run on the dev server), 8 minutes of comparison and report.

## Reuse

Against the starting commit (`a1e7503`, 187 files), with
`git diff -M --name-status a1e7503 HEAD`:

| Fate | Files |
|---|---|
| Unchanged, same path | 21 (`LICENSE`, `README.md`, `.env.example`, `.husky/pre-commit`, two `.github/workflows`, two `.vscode` files, `.cursor/rules/ultracite.mdc`, the four `migration/*.md` briefs, the eight files of the original `tests/` suite) |
| Moved unchanged (to `apps/chatbot/src/` or `apps/chatbot/public/`) | 92 |
| Moved and adapted | 43 (import swaps of M7, the 9 route handlers of M3, the auth layout and pages, `drizzle.config.ts`, `components.json`, the files Biome reordered imports in) |
| Adapted in place | 7 (`package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.json`, `biome.jsonc`, `.gitignore`, `playwright.config.ts` (at the oracle commit)) |
| Rewritten (git: delete + add) | 14 (`app/layout.tsx`, `app/(chat)/layout.tsx`, the two `(chat)` pages, `app/(auth)/auth.ts`, both `actions.ts`, `artifacts/actions.ts`, `proxy.ts`, `api/auth/guest`, `api/files/upload`, `api/chat/[id]/stream`, `lib/constants.ts`, `lib/db/migrate.ts`; the last two are edits git does not pair at 50%) |
| Deleted | 10 (`next.config.ts`, `instrumentation.ts`, `instrumentation-client.ts`, `auth.config.ts`, `[...nextauth]/route.ts`, `sign-out-form.tsx` (unused), `lib/ai/models.test.ts` (dead code), `postcss.config.mjs`, `vercel.json`, `vercel-template.json`) |

Lines outside `tests/`, `migration/`, the lockfile and generated or managed
files (`schema/`, `infra/`, `.agents/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`,
the template's `README.md`): **1,509 added, 1,151 removed**
(`git diff --shortstat -M a1e7503 HEAD -- . ':!tests' ':!migration' ...`).
The oracle adds 1,260 lines under `tests/` and `playwright.config.ts`.
New modules: `lib/auth/{session,server,client,middleware,types}`,
`lib/next-compat/{route,navigation,link,image,cached-fetch}`,
`lib/actions/{chat,auth}` and `api/actions/*`, `api/auth/*`,
`lib/storage.ts`, `lib/request-info.ts`, `src/main.ts`,
`public/theme-color.js`.

## Learning

What I read or ran to learn Putnami, roughly:

- `putnami --help`, `help --all`, `help init`, `help serve` (~10 KB).
- A throwaway workspace (`putnami init web --channel canary`): its
  `AGENTS.md`, `web/AGENTS.md`, the template sources (~12 KB).
- `AI.md` of `@putnami/web` (13 KB), `@putnami/application` (13 KB),
  `@putnami/storage` (9.5 KB).
- Guides, in part: `migration-guide.md` (the head, 4 KB: it is about React
  v1 to v2, but it says route group layouts now nest), `file-based-routing.md`
  of `@putnami/application` (`route.ts`, 2 KB), `sessions.md` (7 KB),
  `http-server.md` (middleware, request context, `HttpResponse`, 8 KB),
  `plugins.md` (lifecycle, 3 KB), `configuration.md` of both packages (CSP,
  `http()`, 3 KB), `document-management.md` (scripts, favicon, 3 KB),
  `styling.md` (Tailwind, 2 KB), `static-files.md` (2 KB), the `doc/`
  listing of `@putnami/storage`.
- Type declarations: `@putnami/web` hook exports, `HttpResponse`,
  `SessionConfig`, `csp.d.ts` (~6 KB); one fruitless grep of the runtime
  bundle for the environment override of `session.cookieSecret` (F6).

About 85 KB in all.

## What I could not migrate

- **The demo base path** (`IS_DEMO=1` → `/demo`, `assetPrefix`, the redirect
  of `/`): removed with `NEXT_PUBLIC_BASE_PATH` (M8).
- **Bot protection** (`botid`): no equivalent; dropped (M11).
- **Vercel telemetry** (`@vercel/otel`, the AI SDK's OpenTelemetry
  integration): dropped; Putnami's `telemetry()` is not wired (M11).
- **Image optimization** (`next/image`): a plain `<img>` (M7).
- **The React Compiler** (`reactCompiler: true`): Bun's build has no Babel
  step; the app runs without it.
- **Fonts** (`next/font/google` Geist): dropped, no CSS read them (M12).
- **The no-flash theme script of `next-themes`**: `next-themes` is kept (it
  does not depend on Next.js), but its inline script is blocked by the page
  CSP, so the theme applies at hydration instead of before the first paint.
  Passing it the request's nonce was not tried.
- **Putnami sessions**: not used, for want of a documented way to feed the
  secret from `AUTH_SECRET` (F6); the app signs its own cookie.
- **Redis** (resumable streams, IP rate limit) was not exercised, as under
  Next.js in this run.
- **CI workflows** (`.github/workflows/*.yml`) still install Node and pnpm
  only; they need the Putnami CLI and Bun to run `putnami lint,test,build`
  and the oracle. The root `README.md` still describes the Next.js template.

## What a migration tool should do first

1. **Inventory and codemod the mechanical part, which is most of it**: the 9
   route handlers went through a 25-line script (M3); the `next/*` imports are
   a swap to compat modules (M7); `NEXT_PUBLIC_*` and client `process.env`
   (M8), `fetch(..., { next })` (M9) are regex work. The inventory should also
   list `history.pushState` calls (M7), `*.test.ts` files no runner of the old
   app ran (M14), data files read at runtime (M16) and `public/` (M15).
2. **Ship the compat layer as a package** (`route()`, `usePathname()` that
   follows `pushState`, `useRouter()`, `Link`, `Image`, `cachedFetch`): this
   run rewrote it from scratch, as both earlier runs did.
3. **Generate the auth and server-action layers from templates**: the session
   cookie, the session gate from `middleware`'s matcher (returning
   `HttpResponse`, F7), one endpoint and one client stub per action (M5, M6).
4. **Write the oracle first, and run it against the production build**: the
   only behavior difference this run found (F9) showed only there, and the
   oracle also found a test-mode bug that had made the original suite pass on
   an error stream.
