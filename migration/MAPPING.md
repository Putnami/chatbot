# Mapping: Next.js constructs to Putnami

Each entry records one construct the migration had to move, and who moved
it: `putnami next migrate` (tool), a manual fix after it, or a hand-written
replacement.

## M1: Streaming spike: a route returning the AI SDK's UI message stream → `endpoint()` returning the same `Response`
- Files: `app/(chat)/api/chat/route.ts` (1)
- Before: `export async function POST(request: Request) { ... return createUIMessageStreamResponse({ stream }); }`
- After (written by `putnami next migrate /api/chat --apply`):
  `export async function handlePOST(request: Request) { /* unchanged */ }`
  `export const POST = endpoint().handle((ctx) => handlePOST(ctx.req));`
- Kind: mechanical (tool)
- Cost: 0 turns beyond running the tool; proven at 13:56 UTC with `curl -N`
  against `putnami serve web --port 3000`: `text/event-stream`,
  `x-vercel-ai-ui-message-stream: v1`, one `data:` event per word, `[DONE]`.
- Notes: no workaround needed; the spike ran after the oracle because of F1.
  The tool kept `after()` of `next/server` and `@vercel/functions` imports in
  the route: both replaced by hand (M8).

## M0: Oracle (before any migration change)
- Files: `tests/characterization/*.test.ts` (5 files, 53 tests), plus the
  existing `tests/e2e` (23 tests).
- Before: the E2E suite only, which passed even when the mock model errored
  (F4).
- After: HTTP contracts of every API route (status, body, ownership), the
  session gate and the guest sign-in, register/login/sign-out, the UI
  message stream protocol, votes, documents, suggestions, uploads,
  visibility and message editing (the two server actions), the model cookie.
- Kind: guided
- Cost: ~40 turns, ~45 minutes.
- Notes: the upload test accepts the storage failure the Next.js app gives
  without Vercel Blob credentials (500 `Upload failed`); with a working
  backend it requires 200 and checks that the url serves the same bytes.
  The auth pages render no toaster, so the auth tests pin the page a user
  lands on and the sidebar, not the toasts.

## M2: Adoption: app at the repository root → `apps/chatbot` in a Putnami workspace
- Files: the whole app (177 files moved, 0 changed)
- Before: a Next.js app at the root, with `playwright.config.ts` and `tests/`.
- After: `putnami init --from next --mode delegate --apply` moved the app to
  `apps/chatbot`, kept the suite at the root and wrote a root `package.json`
  that runs the app's scripts in `apps/chatbot`.
- Kind: mechanical (tool), plus 2 manual steps: `.env.local` copied back to
  the root for the suite (F7), and `.husky/pre-commit` made to run
  lint-staged in `apps/chatbot`, as the skill says.
- Cost: 4 turns, 5 minutes (with F6).

## M3: Target project → `putnami projects create web --template typescript-web --path apps/web --channel canary`
- Files: `apps/web` (new)
- After: template example pages, its tests and its root layout deleted;
  `tsconfig.json` maps `@/*` on `./src/*`, turns on `allowJs` and turns off
  `noPropertyAccessFromIndexSignature`, `noImplicitReturns`,
  `noImplicitOverride`, which the app's code fails.
- Kind: guided (manual, as the skill's step 3 says)
- Cost: 3 turns, 3 minutes.

## M4: Route handlers (`app/**/api/**/route.ts`, 11) → `src/api/**/route.ts` endpoints
- Files: 11 route handlers, 22 methods.
- Before: `export async function GET(request: NextRequest) { const { searchParams } = request.nextUrl; ... }`
- After: `export async function handleGET(request: Request) { const { searchParams } = new URL(request.url); ... }`
  `export const GET = endpoint().handle((ctx) => handleGET(ctx.req));`
- Kind: mechanical (tool: `putnami next migrate <url> --apply`)
- Cost: 1 turn for all 10 remaining routes in one loop.
- Notes: the tool also copied 120 shared modules the routes and pages import,
  rewrote their imports, removed `server-only`, rewrote `fetch(..., { next:
  { revalidate } })` (3 calls), gave a `useRef<T>()` an initial value and
  added 45 packages to `apps/web/package.json`. Left by hand: `api({ prefix:
  '/api' })` in `main.ts` (1 line), the upload's body limit (M10), the
  `[...nextauth]` catch-all (deleted with next-auth, M5).

## M5: next-auth (credentials + guest providers, JWT session) → cookie sessions of `@putnami/application`
- Files: `app/(auth)/auth.ts`, `auth.config.ts`, `api/auth/[...nextauth]`,
  `api/auth/guest/route.ts`, 4 client files using `next-auth/react`, 9
  importers of `next-auth` types.
- Before: `NextAuth({ providers: [Credentials({ authorize }), Credentials({ id: "guest" })], callbacks: { jwt, session } })`
- After: `src/lib/auth/index.ts` (`auth()`, `signInUser()`, `signOut()`,
  `verifyCredentials()`, `signInGuest()` over `useSession`/`setSession`),
  `src/lib/auth/client.tsx` (`SessionProvider` fed by the root layout's
  loader, `useSession()`, `signOut()`), `GET /api/auth/session`, `POST
  /api/auth/signout`; `session.cookieSecret: ${AUTH_SECRET}` in
  `conf/.env.yaml`; `configToken(SessionConfig)` declares the block.
- Kind: rewrite (manual, following `auth.md`)
- Cost: 3 turns, 8 minutes.
- Notes: import rewrites were a `sed` over 3 module names. The guest route
  calls `signInGuest()` and `redirect()`; the session cookie is set on the
  thrown redirect.

## M6: Server actions (3 `"use server"` modules, 6 functions) → `POST /api/actions/<name>` + client stubs
- Files: `app/(auth)/actions.ts`, `app/(chat)/actions.ts`, `artifacts/actions.ts`
- Before: `"use server"; export const login = async (_: State, formData: FormData) => { ... signIn("credentials", ...) }`
- After: `src/api/actions/login/route.ts` holds the body; `app/(auth)/actions.ts`
  exports `login(_, formData)` that posts the form to it. JSON-argument
  actions use one helper, `callAction(name, ...args)`.
- Kind: guided (manual; the tool only lists them)
- Cost: 2 turns, 5 minutes.
- Notes: `saveChatModelAsCookie` had no caller; it became a client function
  that sets the cookie.

## M7: Middleware `proxy.ts` → `http().use(sessionGate)`
- Files: `proxy.ts` (copied by the tool, rewritten by hand)
- Before: `export async function proxy(request: NextRequest) { ... getToken(...) ... NextResponse.redirect(...) }` with a matcher.
- After: `src/lib/session-gate.ts`, an `HttpMiddleware`: `/ping` answers
  `pong`, `/api/auth/*`, framework paths (`/_*`, `*.data`) and files with an
  extension pass, then `await auth()` and `redirect(...)`.
- Kind: guided (manual)
- Cost: 1 turn.
- Notes: a client navigation's `.data` requests pass the middleware, so the
  `(auth)` group got a `layout.loader.ts` that repeats the signed-in redirect
  (after register, `router.refresh()` must land on `/`).

## M8: Vercel services → local modules or dropped
- Files: `api/chat/route.ts`, `api/files/upload/route.ts`, `lib/ai/prompts.ts`,
  `app/(chat)/layout.tsx`, `app/layout.tsx`
- `@vercel/functions` `geolocation`/`ipAddress` → `src/lib/request-info.ts`
  reading the same headers; `after()` of `next/server` → a `waitUntil` that
  lets the promise run; `botid` → dropped (no counterpart; the chat route no
  longer refuses bots); `@vercel/blob` → M10; `@vercel/analytics`,
  `@vercel/otel`, `instrumentation*.ts` → not ported (the starting app
  imported neither analytics nor otel from a page; `instrumentation.ts`
  registered `@vercel/otel`).
- Kind: guided (manual)
- Cost: 1 turn.

## M9: Layouts (root, `(chat)`, `(auth)`) → `layout().render()` + `layout.loader.ts`
- Files: 3 layouts.
- Before: `export default function RootLayout({ children }) { return <html ...><head><script dangerouslySetInnerHTML .../></head><body>...{children}</body></html> }` with `metadata`, `next/font`, `SessionProvider`.
- After: `layout().render(function RootLayout() { const { user } = useLoaderData(); ... <Lang/><Title/><Meta/> ... <Outlet/> })`;
  the theme-color inline script became an effect; `next/font` dropped (no
  CSS rule read its variables); the `(chat)` layout's `auth()` and
  `cookies()` reads moved to its `layout.loader.ts`; `<Suspense>` around them
  dropped.
- Kind: guided (manual: the tool copied the files, rewrote `next/link` and
  `next/script`, and listed the rest)
- Cost: 2 turns, 5 minutes.

## M10: Upload to Vercel Blob → public `@putnami/storage` bucket
- Files: `api/files/upload/route.ts`
- Before: `const data = await put(safeName, fileBuffer, { access: "public" }); return NextResponse.json(data);`
- After: `Bucket("files", { public: true, ... })`, `storagePlugin()` and
  `storageServer()` in `main.ts`, `storage("files").put(`${uuid}/${name}`, ...)`,
  answer `{ url, pathname, contentType, downloadUrl }`; `.maxBodySize(6 MiB)`
  so the handler's own 5 MB check answers, not a 413.
- Kind: guided (manual)
- Cost: 1 turn.

## M11: `next/navigation` → `src/lib/navigation.ts` over `@putnami/web`
- Files: 9 importers (`useRouter`, `usePathname`)
- After: `useRouter()` over `useNavigate()` and `useRevalidator()`;
  `usePathname()` over `useLocation()` plus a patch of `pushState` and
  `replaceState` (the documented gap); imports rewritten with `sed`.
- Kind: guided (manual; a shared module any App Router app needs)
- Cost: 1 turn.

## M12: Client `process.env` → `putnami.react.public`, guards
- Files: 15 modules reading `NEXT_PUBLIC_BASE_PATH`; `lib/constants.ts`,
  `lib/ai/models.ts`
- After: `NEXT_PUBLIC_BASE_PATH: ""` under `putnami.react.public` in
  `conf/.env.yaml` (no source change); `typeof process` guards on the two
  shared modules the client bundle reads (`PLAYWRIGHT`, `IS_DEMO`), which
  the tool does not guard because they are not `"use client"` modules.
- Kind: mechanical (config) / guided (guards, from the build's warnings)
- Cost: 1 turn.

## M13: No CSP → a page CSP
- Files: `src/main.ts`
- After: `react({ securityHeaders: { contentSecurityPolicy } })` allowing
  model logos (`https:` images), KaTeX's `data:` fonts, Pyodide from
  `cdn.jsdelivr.net` (script, connect, `wasm-unsafe-eval`) and next-themes'
  inline script by its hash.
- Kind: guided (manual)
- Cost: 1 turn. Without it the page rendered but did not hydrate (F10).

## M14: Build-time migrations → a plugin's `migrate()` hook
- Files: `lib/db/migrate.ts`, `lib/db/migrations/`, `drizzle.config.ts`
- After: `src/lib/db/migrate-plugin.ts` runs the same Drizzle migrator
  before the server starts, from `src/lib/db/migrations` under the project
  folder.
- Kind: guided (manual)
- Cost: 1 turn.

## M15: Tailwind 4, public files, metadata images
- `postcss.config.mjs` dropped; `tailwindcss`, `bun-plugin-tailwind`,
  `@tailwindcss/typography`, `tailwindcss-animate`, `katex` added with
  `putnami deps add`; the `@source` path in `globals.css` re-rooted;
  `public/` moved; `opengraph-image.png`, `twitter-image.png`,
  `favicon.ico` copied to `public/` with `og:image`/`twitter:image` metas.
- Kind: mechanical (manual here)
- Cost: 1 turn.

## M16: Type errors after the move
- `@types/react` 18 resolved for moved code: pinned 19 in the
  `overrides` of `pnpm-workspace.yaml`, as `tooling.md` says; then 3
  `RefObject<T | null>` casts and 1 `typeof fetch` cast (Bun's `fetch`
  type has `preconnect`), `Buffer.from` for the storage `put`.
- Kind: mechanical
- Cost: 3 turns.

## M17: An app race that the faster server surfaces: autofocus vs. an open popover
- Files: `components/chat/multimodal-input.tsx`
- Before: `setTimeout(() => textareaRef.current?.focus(), 100)` after mount.
- After: the timer skips the focus when another control already has it.
- Kind: guided (manual, 4 lines)
- Cost: 4 turns, 8 minutes (two 4-minute failing runs, a DOM probe).
- Notes: `model-selector.test.ts › can select a different model` clicks the
  selector right after `goto`; the textarea then takes the focus and Radix
  closes the popover. It failed 2 of 3 full runs on Next.js too (F5), and 2
  of 5 alone on the production executable. The fix is in the app, not the
  test; it matches what an earlier run found (read after this run's oracle
  passed, see the report).

## M18: The oracle's one change: the stop-button test pinned the server's speed
- Files: `tests/e2e/api.test.ts` ("shows stop button during generation")
- Before: send, then `expect(stopButton).toBeVisible({ timeout: 5000 })`.
- After: the same, after `page.route("**/api/chat", ...)` holds the request
  for 1 s.
- Kind: guided
- Cost: 2 turns, 4 minutes.
- Notes: on the production executable the mock's 7-word reply streams in
  ~70 ms; the button showed and hid between two polls in 5 of 20 repeats.
  Under `next dev` the request was slower. No user sees the difference. The
  only test change since the oracle commit (`695e731`); the playwright
  config's server command also changed (M19).

## M19: The suite's server command
- Files: `playwright.config.ts`
- Before: `webServer.command: "pnpm dev"` (`next dev`).
- After: `process.env.PLAYWRIGHT_SERVER_COMMAND ?? "putnami serve web --port 3000"`.
- Kind: mechanical
- Notes: the suite reuses a server already answering `/ping`, which is how
  it ran against the production executable.
