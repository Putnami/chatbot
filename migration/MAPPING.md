# Mapping, Next.js to Putnami (tooling run)

Each entry says whether `putnami next plan` / `putnami next migrate` did it, or it was done by hand.

## M0: pre-migration change to the test harness (not a Next.js construct)
- Files: `lib/ai/providers.ts` (1), `playwright.config.ts` (1)
- Before: under `PLAYWRIGHT`, `getLanguageModel(modelId)` asked the mock provider for the real
  model id (`moonshotai/kimi-k2.5`); the mock only knows `chat-model`, so every chat answered
  with `{"type":"error","errorText":"Oops, an error occurred!"}`. The existing E2E suite was
  green anyway because it only checks that the assistant bubble has some text.
- After: every chat model id resolves to the mock `chat-model` under test, so the oracle can pin
  the real stream (text deltas, saved assistant message, votes on it).
- Kind: guided
- Cost: 2 turns, 5 minutes
- Notes: `playwright.config.ts` gains a `characterization` project and reads
  `PLAYWRIGHT_CHROMIUM_PATH` (F1). The oracle runs against Next.js with a local stand-in for
  the Vercel Blob API (`tests/support/fake-blob-server.mjs`, `VERCEL_BLOB_API_URL`), since there
  is no Vercel token. The UI upload test asserts the upload call, not the preview: `next/image`
  refuses the stand-in's host.

## M1: streaming spike: a route handler returning the AI SDK stream → endpoint + `toHttpResponse`
- Files: `app/(chat)/api/chat/route.ts` (1); the same wrapper serves every route handler (10)
- Before: `return createUIMessageStreamResponse({ stream, ... })` from `export async function POST(request)`
- After (`migrate` wrote the first line, the wrapper is by hand):
  `export const POST = endpoint().handle(async (ctx) => toHttpResponse(await handlePOST(ctx.req)));`
  with `toHttpResponse(r) = new HttpResponse(r.body, { status, headers: Object.fromEntries(r.headers.entries()) })`
- Kind: mechanical (migrate) + guided (the wrapper, a 0.7.1 gap)
- Cost: 3 turns, 6 minutes
- Notes: result at 19:20 UTC: the stream reaches the client chunk by chunk, with
  `text/event-stream` and `x-vercel-ai-ui-message-stream: v1`. Without the wrapper,
  `@putnami/application` 0.7.1 answers a returned `Response` as `{}` (JSON); the mapping.md
  of the extension says "A returned `Response` is sent as is", true only of a later release.
  Passing `response.headers` (a `Headers`) to `HttpResponse` drops them silently; a plain
  object keeps them.

## M2: `app/**/route.ts` route handlers → `src/api/**/route.ts` endpoints
- Files: 10 route handlers (`putnami next migrate <route> --to apps/web --apply`, one each)
- Before: `export async function GET(request: Request) { ... }`
- After: `async function handleGET(request: Request) { ... }`
  `export const GET = endpoint().handle((ctx) => handleGET(ctx.req));`, route groups dropped,
  `NextRequest`/`NextResponse.json` → `Request`/`Response.json`, `maxDuration` dropped.
- Kind: mechanical: done by `migrate`
- Cost: 1 turn, 2 minutes for all ten
- Notes: by hand: `api({ prefix: "/api" })` in `main.ts` (listed by migrate), the M1 wrapper,
  `.maxBodySize()` on the upload (listed by migrate). The first migrate of `/api/chat` copied
  69 modules it imports (components, hooks, lib) and rewrote their imports.

## M3: `next-auth` (credentials + guest providers, JWT callbacks) → Putnami cookie sessions
- Files: `app/(auth)/auth.ts`, `auth.config.ts`, `[...nextauth]/route.ts`, `guest/route.ts`,
  13 importers of `auth`/`Session`/`User`, 4 of `next-auth/react`
- Before: `NextAuth({ providers: [Credentials(...), Credentials({ id: "guest" })], callbacks: { jwt, session } })`
- After: `src/lib/auth/index.ts`: `auth()` over `useSession("user")`, `signInUser()`, `signOut()`,
  `verifyCredentials()` (the `authorize()` body, dummy compare kept), `signInGuest()`;
  `src/lib/auth/client.tsx`: `SessionProvider` fed by the root layout loader, `useSession()`,
  `signOut()`; `GET /api/auth/session`, `POST /api/auth/signout`; `conf/.env.yaml`:
  `session.cookieSecret: ${AUTH_SECRET}`.
- Kind: rewrite (by hand, following auth.md; `plan` and `migrate` only list it)
- Cost: 4 turns, 10 minutes
- Notes: the guest route redirects with `redirect(path, 307)` of `@putnami/application`, not a
  `Response`, so the session cookie is set on it. 0.7.1 wants a 64-hex `cookieSecret` (F7).

## M4: server actions (`"use server"`) → `POST /api/actions/<name>` + client modules
- Files: `app/(auth)/actions.ts` (login, register), `app/(chat)/actions.ts`
  (deleteTrailingMessages, updateChatVisibility, saveChatModelAsCookie), `artifacts/actions.ts`
  (getSuggestions): 3 modules, 6 functions
- Before: `"use server"; export const login = async (_: State, formData: FormData) => {...}`
- After: `src/api/actions/login/route.ts` (`endpoint().handle(...)`, form body), and
  `src/lib/auth/actions.ts`: `export const login = (_, formData) => callFormAction("login", formData)`;
  JSON-array arguments for the others (`callAction(name, args)`).
- Kind: guided (by hand; `migrate` copied the modules and listed them)
- Cost: 2 turns, 6 minutes
- Notes: `saveChatModelAsCookie` had no caller and was dropped. `signIn("credentials")` inside
  `register` became `verifyCredentials` + `signInUser`.

## M5: `proxy.ts` middleware with a matcher → `http().use(proxy)`
- Files: `proxy.ts` (1)
- Before: `export async function proxy(request: NextRequest) { ... getToken(...) ... NextResponse.redirect(...) }`
- After: `export const proxy: HttpMiddleware = async (ctx, next) => { ... await auth() ... return redirect(path, 307) }`,
  framework paths (`/_*`, `.data`, files with an extension) let through as the matcher did.
- Kind: guided (by hand; `migrate` copied the file unchanged)
- Cost: 1 turn, 3 minutes
- Notes: `new Response("pong")` → `new HttpResponse("pong")`. The `/login`/`/register` redirect of a
  signed-in user is repeated in loaders of those pages (revalidations skip the middleware).

## M6: `next/navigation` → `src/lib/navigation.ts` over `useNavigate`/`useLocation`/`useRevalidator`
- Files: 9 importers
- Before: `import { usePathname, useRouter } from "next/navigation"`
- After: `import { usePathname, useRouter } from "@/lib/navigation"` (sed), with the `pushState` patch of gaps.md
- Kind: guided (module by hand, import swap mechanical)
- Cost: 1 turn, 3 minutes
- Notes: `migrate` lists each importer but does not swap the import nor write the module.

## M7: client `process.env.NEXT_PUBLIC_BASE_PATH` → dropped
- Files: 13 (37 reads)
- Before: `` fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/vote`) ``
- After: `` fetch(`/api/vote`) ``
- Kind: mechanical
- Cost: 1 turn, 2 minutes
- Notes: `migrate` guarded the reads (`typeof process === "undefined" ? ...`) in 9 files but left
  4 files it copied (`artifact.tsx`, `message-actions.tsx`, ...) unguarded; one perl substitution
  removed both forms. `lib/constants.ts` and `lib/ai/models.ts` (imported by client code) read
  other variables at module level: guarded by hand.

## M8: root, `(auth)` and `(chat)` layouts → `layout().render()` + `layout.loader.ts`, group shells
- Files: `app/layout.tsx`, `app/(auth)/layout.tsx`, `app/(chat)/layout.tsx` (3)
- Before: `export default function RootLayout({ children }) { return <html ...><body>...{children}</body></html> }`,
  `async function SidebarShell() { const [session, cookieStore] = await Promise.all([auth(), cookies()]) ... }`
- After: `export default layout().render(function RootLayout() { const { isCollapsed, user } = useLoaderData(); ... <Outlet /> })`,
  `<Lang>`, `<Title>`, `<Meta>`; `layout.loader.ts` reads `auth()` and the `sidebar_state` cookie;
  the group layouts are components the root layout picks by path (F8).
- Kind: guided (by hand; `migrate` copied the three files unchanged and listed the rule)
- Cost: 4 turns, 12 minutes
- Notes: `next/font` dropped (no CSS rule reads `--font-geist`); the inline theme-color script
  became an effect; `next/script` (pyodide, `lazyOnload`) became an effect that appends the script
  on `load` (`Script` is not in 0.7.1); `<Suspense>` fallbacks around server reads dropped.
  The session in the sidebar follows the session context, since `router.refresh()` does not
  re-render the layout with the new user. Hydration gate: F11.

## M9: pages → `page().render()`, plus loaders for the middleware redirect
- Files: `(chat)/page.tsx`, `(chat)/chat/[id]/page.tsx`, `(auth)/login/page.tsx`, `(auth)/register/page.tsx` (4)
- Before: `export default function Page() { return null; }`
- After: `export default page().render(function Page() { return null; });`; `login`/`register` get
  a `loader.ts` that throws `redirect("/")` for a signed-in user.
- Kind: mechanical (migrate) + guided (the loaders)
- Cost: 1 turn, 2 minutes
- Notes: `next/link` → `Link to` done by migrate; two external links became `<a href>` by hand
  (migrate listed them).

## M10: `@vercel/blob` `put()` → public `Bucket` of `@putnami/storage` + a read endpoint
- Files: `app/(chat)/api/files/upload/route.ts` (1)
- Before: `const data = await put(safeName, fileBuffer, { access: "public" }); return NextResponse.json(data);`
- After: `await (await storage("files")).put(`${randomUUID()}/${safeName}`, Buffer.from(fileBuffer), { contentType })`,
  answer `{ url, pathname, contentType }` with an absolute `url` under `/api/files/blob/` (F10),
  `endpoint().maxBodySize(10 MiB)`.
- Kind: guided (by hand)
- Cost: 3 turns, 10 minutes
- Notes: the URL must stay absolute: the chat API validates attachment URLs with `z.url()`.

## M11: `@vercel/functions`, `botid`, `after()`, `@vercel/analytics`, `@vercel/otel`, `instrumentation*.ts`
- Files: `app/(chat)/api/chat/route.ts`, `lib/ai/prompts.ts`, `instrumentation.ts`, `instrumentation-client.ts`
- Before: `geolocation(request)`, `ipAddress(request)`, `checkBotId()`, `createResumableStreamContext({ waitUntil: after })`, `registerOTel(...)`, `initBotId(...)`
- After: `src/lib/request-geo.ts` reads `x-forwarded-for` and the `x-vercel-ip-*` headers; bot check
  dropped (no counterpart); `waitUntil` lets the promise run; OpenTelemetry registration and
  `@vercel/analytics` (never imported by the app) dropped.
- Kind: guided (by hand; `migrate` listed the imports)
- Cost: 1 turn, 4 minutes

## M12: Content Security Policy
- Files: `src/main.ts`
- Before: none (Next.js sends no CSP)
- After: `securityHeaders({ contentSecurityPolicy })` with jsDelivr (pyodide), `https:` images
  (model logos), `data:` fonts (KaTeX); `react({ securityHeaders: false })`
- Kind: guided
- Cost: 1 turn, 4 minutes

## M13: Drizzle migrations at build time → before the server starts
- Files: `lib/db/migrate.ts`, `lib/db/migrations/`, `drizzle.config.ts`, the `build` script
- Before: `"build": "tsx lib/db/migrate && next build"`
- After: `src/lib/db/migrate.ts` exports `runMigrations()`, awaited in `src/serve.ts` before
  `bootstrapServe(app)`; the folder is read from the project folder (`src/lib/db/migrations`),
  where the executable is started.
- Kind: guided (by hand; `plan` did not list `migrate.ts`, which no route imports)
- Cost: 1 turn, 3 minutes

## M14: tooling: Biome, TypeScript, Tailwind, the oracle, the commit hook
- Files: `biome.jsonc`, `tsconfig.json`, `postcss.config.mjs`, `playwright.config.ts`, `.husky/`, `components.json`
- Before: the app's Biome config with the `ultracite/biome/next` preset, `@/*` on `./*`,
  Tailwind through PostCSS, `webServer: { command: "pnpm dev" }`, a lint-staged hook.
- After: `apps/web/biome.jsonc` (`"root": false`, re-rooted on `src/`, Next preset dropped,
  `schema`/`infra`/migrations excluded), `@/*` on `./src/*` with `allowJs` and three strict
  flags off, `@types/react` 19 pinned in `pnpm-workspace.yaml` overrides, `bun-plugin-tailwind`
  in place of PostCSS (the `@source` path re-rooted), the oracle at the repository root with
  `PLAYWRIGHT_WEB_SERVER` (default `putnami serve web --port 3000`), the hook removed (it ran
  `ultracite fix` of the Next.js app).
- Kind: guided
- Cost: 4 turns, 10 minutes
- Notes: `putnami lint` (fix mode) formats but does not apply Biome's import sorting, which
  `--no-fix` then reports; `biome check --write` did it. It also rewrote the ignored
  `.data/storage/**.meta.json` files.

## M15: one oracle test changed: the stop button test pinned a duration
- Files: `tests/e2e/api.test.ts` ("shows stop button during generation")
- Before: send, then `expect(stopButton).toBeVisible({ timeout: 5000 })`
- After: the same, after `page.route("**/api/chat", ...)` holds the request for 1 s
- Kind: guided
- Cost: 2 turns, 6 minutes
- Notes: on the production executable the mock model's 7-word reply streams in ~70 ms
  (measured: the button shows at ~70 ms and hides at ~140 ms after the click), shorter than the
  assertion's polling interval; the test failed 1 run in 3. Under `next dev` the same request took
  long enough. No user sees the difference: the test pinned the server's speed. This is the only
  change to the oracle since the oracle commit; the delay is set in the test, not in the app.
