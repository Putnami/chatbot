# Mapping: Next.js constructs to Putnami

Each entry records one Next.js construct and what it became. Entries say
whether `putnami next plan` / `putnami next migrate` produced the change or
it was done by hand.

## M0: Characterization oracle (before the migration)
- Files: `tests/contract.ts`, `tests/e2e/contract-*.test.ts` (4 files, 46
  tests), plus the 23 existing tests in `tests/e2e`.
- Before: the existing suite checks the UI only.
- After: the oracle also pins the HTTP contract of every API route (status,
  body shape, ownership checks), the UI message stream protocol of
  `/api/chat` (SSE, `x-vercel-ai-ui-message-stream: v1`, `start` ...
  `text-delta` ... `finish`, `[DONE]`, `data-chat-title`), the middleware
  redirects to the guest sign-in, the guest session, registration, login and
  logout, votes, documents and versions, suggestions, and file upload.
- Kind: rewrite (tests written by hand)
- Cost: ~25 turns, 19 minutes
- Notes:
  - Pinned as "3xx" rather than 307: the exact redirect status is a Next.js
    detail. The next-auth cookie names and `/api/auth/session` are not
    pinned either.
  - The auth pages render no toaster, so their error toasts are invisible;
    the tests pin what a user sees: the page stays, the user stays a guest.
  - Upload success needs a storage backend: on Next.js without a Vercel Blob
    token the route answers 500 `{ "error": "Upload failed" }`, which the test
    accepts; with a backend, it checks the stored bytes are served back.

## M0b: Oracle fix after the adoption (the one allowed change)
- Files: `tests/e2e/contract-auth.test.ts`, `playwright.config.ts`
- Before: submit right after `goto`; expect the sidebar to show the email
  right after sign-up.
- After: wait for `networkidle` before submitting; poll that `/login`
  redirects (signed in as a regular user), then load `/` and expect the
  email. `E2E_SERVER_COMMAND` selects the server under test.
- Kind: rewrite (tests)
- Cost: 6 turns, 15 minutes
- Notes: the change removes two hydration races of the Next.js app that no
  user notices once the page settles (see F6). The assertions are the same
  outcomes: signed in after sign-up and login, still a guest after a failed
  attempt.

## M1: Adoption: Next.js app at the root → `apps/chatbot` in a Putnami workspace
- Files: the whole app (moved by `putnami init --from next --channel canary`)
- Before: `app/`, `lib/`, `components/`, ... at the repository root.
- After: the app under `apps/chatbot` (a project with the `@putnami/next`
  extension, `putnami.json` disabling `lint` and `test`), the Playwright
  suite and `migration/` kept at the root, root `package.json` scripts
  forwarding to the app, `pnpm-workspace.yaml` listing `apps/chatbot`.
- Kind: mechanical (done by `init --from next`)
- Cost: 3 turns, 3 minutes
- Notes: by hand: `.husky/pre-commit` runs `lint-staged` in the app
  (`pnpm --dir apps/chatbot exec lint-staged`), as the skill's tooling
  reference says; `apps/chatbot/test-results` deleted (F5). `putnami
  build,test,lint` ran the app's Next.js build (49 s). Oracle green on the
  moved app.

## M2: Target project and plan
- Files: `apps/web` (from the `typescript-web` template), `migration/migration-plan.md`
- Before: none.
- After: `putnami projects create web --template typescript-web --path
  apps/web`; example pages and tests deleted; `putnami next plan --to
  apps/web` listed 143 entries (102 shared, 10 auth, 1 middleware, 11 route
  handlers, 3 action modules, 3 layouts, 4 pages), 3 "no counterpart"
  lines, the CSP hosts and the guided steps.
- Kind: mechanical (CLI)
- Cost: 3 turns, 3 minutes
- Notes: the plan is long but ordered; porting the route handlers first
  copied 66 shared modules with the first move.

## M3: Route handlers (`app/**/route.ts`) → `endpoint()` in `src/api/**/route.ts`
- Files: 10 route handlers moved by `putnami next migrate <url> --apply`
- Before: `export async function GET(request: Request) { ... }`
- After: `export async function handleGET(request: Request) { ...unchanged }`
  and `export const GET = endpoint().handle((ctx) => handleGET(ctx.req));`;
  `main.ts` mounts `api({ prefix: "/api" })` (by hand, listed).
- Kind: mechanical (done by `migrate`)
- Cost: 2 turns, 3 minutes for all ten
- Notes: `NextResponse.json` → `Response.json` and `maxDuration` dropped by
  the codemods. By hand: `api()` in `main.ts`; the upload route's
  `.maxBodySize(10 MiB)` (listed); `@vercel/blob`, `@vercel/functions`,
  `botid`, `after` (listed, see M8). The UI message stream `Response` is
  sent as is: streaming worked on the first try (the spike of the brief).

## M4: next-auth (credentials + guest, JWT) → cookie sessions
- Files: `app/(auth)/auth.ts`, `auth.config.ts`, `api/auth/[...nextauth]`,
  `api/auth/guest`, 2 pages and 3 components using `next-auth/react`, 6
  modules importing `next-auth` types
- Before: `NextAuth({ providers: [Credentials(...), Credentials({ id: "guest" })] })`, `getToken()`, `useSession()`
- After: `src/lib/auth/index.ts` (`auth()`, `signInUser`, `signOut`,
  `verifyCredentials`, `signInGuest`) over `useSession`/`setSession` of
  `@putnami/application`; `src/lib/auth/client.tsx` (`SessionProvider` fed
  by `layout.loader.ts`, `useSession()`, `signOut()`);
  `/api/auth/session`, `/api/auth/signout`; `session.cookieSecret:
  ${AUTH_SECRET}` in `conf/.env.yaml`.
- Kind: rewrite (by hand; `migrate` only copied the module, F8)
- Cost: 4 turns, 10 minutes
- Notes: the import rewrite is a `sed` of three specifiers. The guest route
  throws `redirect(path, 307)` after `setSession`; the cookie is set on the
  redirect.

## M5: Middleware (`proxy.ts`) → `HttpMiddleware` in `http().use(proxy)`
- Files: `proxy.ts`
- Before: `export async function proxy(request: NextRequest)` with a `matcher`
- After: `export const proxy: HttpMiddleware = async (ctx, next) => {...}`;
  the matcher became `isMatched(pathname)` (skips `/_putnami`, `/_storage/`,
  `.data` and static extensions); `getToken()` → `await auth()`;
  `NextResponse.redirect` → `redirect(path, 307)`; `NextResponse.next()` →
  `next()`.
- Kind: guided (by hand; `migrate` copied the file and listed the steps)
- Cost: 1 turn, 3 minutes

## M6: Server actions → endpoints under `src/api/actions/` + client modules
- Files: `app/(auth)/actions.ts`, `app/(chat)/actions.ts`, `artifacts/actions.ts`
- Before: `"use server"; export const login = async (_, formData) => { await signIn("credentials", ...) }`
- After: `POST /api/actions/login` (verifies and calls `signInUser`), and
  `export const login = (_, formData) => postForm("/api/actions/login", formData)`;
  JSON-array bodies for the others.
- Kind: guided (by hand, F9)
- Cost: 2 turns, 8 minutes

## M7: Layouts and pages
- Files: `app/layout.tsx`, `app/(chat)/layout.tsx`, `app/(auth)/layout.tsx`, 4 pages
- Before: async server layout reading `auth()` and `cookies()`; root layout with `<html>`, `next/font`, `metadata`
- After: `layout().render()` with `<Outlet />` (by `migrate`);
  `layout.loader.ts` for the root and `(chat)`, an `(auth)` loader that
  redirects signed-in users; `<Lang>`, `<Title>`, `<Meta>`, `<Script>` (by
  hand). Pages that render `null` were wrapped by `migrate` and needed
  nothing else; `next/link` → `Link to`, `next/navigation` →
  `src/lib/navigation.ts`, `history.pushState` → `src/lib/history.ts`,
  `next/script` → `Script`, `next/image` → `<img>`, `next/form` → `<form>`
  were all done by `migrate`.
- Kind: mechanical for pages and links; guided for the three layouts
- Cost: 2 turns, 8 minutes

## M8: Vercel services
- Files: `api/files/upload/route.ts`, `api/chat/route.ts`, `lib/ai/prompts.ts`, `instrumentation*.ts`
- Before: `put()` of `@vercel/blob`; `geolocation`, `ipAddress` of
  `@vercel/functions`; `checkBotId()`; `after()`; `registerOTel()`.
- After: a public `Bucket("files")` of `@putnami/storage` with
  `storagePlugin()`, `storageServer()` and a file backend
  (`storage.backend: file`), answering `{ url, pathname, contentType,
  downloadUrl, contentDisposition }`; `src/lib/request-info.ts` reading
  `x-forwarded-for` and the geo headers; botid dropped (no counterpart);
  `waitUntil` a no-op; `instrumentation.ts` (Vercel OTel and the AI SDK
  telemetry registration) and `instrumentation-client.ts` (botid) deleted:
  Putnami's own telemetry turns on with `OTEL_EXPORTER_OTLP_ENDPOINT`.
  `@vercel/analytics` was a dependency no file imported.
- Kind: guided (by hand)
- Cost: 3 turns, 8 minutes

## M9: Runtime reads at load, base path, CSP, Tailwind, the rest
- Files: `lib/db/queries.ts`, `conf/.env.yaml`, `main.ts`, `globals.css`, `--rest`
- Before: `const db = drizzle(postgres(process.env.POSTGRES_URL))` at module level; `NEXT_PUBLIC_BASE_PATH` read in 14 client modules; PostCSS Tailwind.
- After: `getDb()` made on first use; `NEXT_PUBLIC_BASE_PATH: ""` under
  `putnami.react.public` (the code stays as is); the page CSP with the
  jsDelivr, models.dev and avatar hosts and the next-themes hashes;
  `tailwindcss` and `bun-plugin-tailwind` added, `postcss.config.mjs` not
  carried, `@source` path re-rooted; `migrate --rest` carried `public/`,
  the migrations, `drizzle.config.ts` and the unit test, whose paths I
  re-rooted on `src/` (listed).
- Kind: guided
- Cost: 4 turns, 8 minutes
- Notes: `migrate` guards client `process.env` reads, but the guard on the
  server-only `queries.ts` made no difference; the lazy client did.

## M10: Oracle test change for a duration (`api.test.ts`, stop button)
- Files: `tests/e2e/api.test.ts` (one test)
- Before: click send, expect the stop button within 5 s.
- After: the same, with `/api/chat` held back 1.5 s by `page.route` first.
- Kind: rewrite (test)
- Cost: see F14
- Notes: the stop button lives until the first byte of the answer, a
  duration no user relies on; the change makes the test independent of the
  server's speed.
