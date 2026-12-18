# Mapping, Next.js to Putnami (canary run 2)

## M1: AI SDK UI message stream from a route handler → `endpoint()` returning the `Response`
- Files: `app/(chat)/api/chat/route.ts` (1)
- Before: `export async function POST(request: Request) { ...; return createUIMessageStreamResponse({ stream }); }`
- After: `export default endpoint().handle(async (ctx) => { const body = await ctx.req.json(); ...; return createUIMessageStreamResponse({ stream }); });` in `src/api/chat/post.ts`, with `api({ prefix: '/api' })` in `main.ts`.
- Kind: mechanical
- Cost: spike, 6 turns, ~2 minutes (16:38 to 16:40 UTC), in a throwaway workspace from `putnami init web --channel canary`.
- Notes: **Spike result, 16:40 UTC: works with no workaround.** A Putnami endpoint that returns a web `Response` sends it as is: `Content-Type: text/event-stream`, `x-vercel-ai-ui-message-stream: v1`, chunked, events arrive one by one (checked with `curl -N`). A Putnami page using `useChat` from `@ai-sdk/react` posts to `/api/chat` and renders the mock model's reply (checked in Chromium: status goes back to `ready`, the text is complete). The framework adds its security headers (CSP, `X-Frame-Options`...) to the stream response; they do not disturb the SSE. No CSRF token is needed on an `endpoint()` POST from `fetch`. `putnami serve` ignores `PORT`: it proxies `http://<project>.localhost:3000/` to a random port; the production executable takes `PORT`.

## Pre-migration changes (made on Next.js, before the oracle)

These are not Next.js constructs; they make the oracle meaningful and stay
through the migration.

- `lib/ai/providers.ts`: in tests, `getLanguageModel(id)` asked the mock
  provider for the real model id (`moonshotai/kimi-k2.5`), which it does not
  know, so every chat answered `{"type":"error","errorText":"Oops, an error occurred!"}`.
  The existing suite passed anyway (it only checks that an assistant bubble has
  text). Every id now maps to the mock `chat-model`.
- `next.config.ts`: `images.unoptimized` when `PLAYWRIGHT` is set. The upload
  tests store files on a local stand-in for Vercel Blob
  (`tests/support/fake-blob-server.mjs`), a host `next/image` refuses, which
  crashes the page ("This page couldn't load").
- `playwright.config.ts`: `PW_CHROMIUM_PATH`, `E2E_SERVER_COMMAND`, the
  fake blob server as a second web server, a `line` reporter on CI.

What the oracle found on Next.js, pinned as is:
- The auth pages have no `<Toaster>` (it lives in the `(chat)` layout), so
  "Invalid credentials!" and "Account already exists!" are never visible; the
  visible outcome is staying on the page.
- The chat header (and its visibility selector) only renders when the
  sidebar is open, which the `sidebar_state=true` cookie decides server-side.
- `/api/history?starting_after=<id>` lists chats newer than `<id>`,
  `ending_before=<id>` older ones.
- No toast on register success survives the redirect to `/`.

## M2: Repository layout → a Putnami workspace with the app in `apps/chatbot`
- Files: the whole app: `app/`, `components/`, `hooks/`, `lib/`, `artifacts/`, `public/` (155 files)
- Before: a single Next.js package at the root.
- After: `putnami init --project chatbot --project-path apps/chatbot --channel canary` at the root (pnpm kept, `pnpm-workspace.yaml` gets `packages` and a `catalog`). `components/ hooks/ lib/ artifacts/` moved with `git mv` to `apps/chatbot/src/`, `public/` to `apps/chatbot/public/`, `app/` rewritten into `apps/chatbot/src/app/` (pages) and `apps/chatbot/src/api/` (endpoints). The root keeps the oracle (`tests/`, `playwright.config.ts`), Biome and the commit hook.
- Kind: mechanical
- Cost: 6 turns, ~8 minutes, with F3 and F4.
- Notes: `tsconfig` `paths` `@/*` → `./src/*` keeps every `@/` import unchanged. Moved code needs `noPropertyAccessFromIndexSignature: false`, `noImplicitReturns: false` and `allowJs: true` (one `.js` module, `lib/editor/diff.js`). The template's `@types/react` 19 (the app had 18) surfaced 3 `RefObject` errors and Bun's `typeof fetch` (`preconnect`) 1: casts.

## M3: Route handlers (`app/**/route.ts`, named `GET`/`POST`/...) → `src/api/**/route.ts` with `endpoint()` exports
- Files: 9 handlers (`chat`, `chat/[id]/stream`, `document`, `history`, `messages`, `models`, `suggestions`, `vote`, `files/upload`)
- Before: `export async function GET(request: Request) { ... return Response.json(x); }`
- After: `async function getHandler(request: Request) { ...unchanged... }` and `export const GET = route(getHandler);` where `route(h) = endpoint().handle((ctx) => h(ctx.req))` (`src/lib/next-compat/route.ts`, 18 lines).
- Kind: mechanical (a 25-line Python script did all 9)
- Cost: 2 turns, ~3 minutes.
- Notes: `api({ prefix: "/api" })` keeps the URLs. `ctx.req` is the native `Request` and a returned `Response` is sent as is, so the bodies did not change. `NextRequest.nextUrl` → `new URL(request.url)`, `NextResponse.json` → `Response.json`. The upload route needs `endpoint().maxBodySize(10 MiB)`: the server's default is 1 MiB and the app answers its own 400 above 5 MB.

## M4: `proxy.ts` (Next.js middleware with a matcher) → a global `http()` middleware
- Files: `proxy.ts` (1)
- Before: `export async function proxy(request: NextRequest) { ... NextResponse.redirect(...) }` with `config.matcher`
- After: `const server = http(); server.use(sessionGuard);` in `main.ts`; `sessionGuard: HttpMiddleware = (ctx, next) => ...` returns `HttpResponse.redirect(url, 307)` or `next()`.
- Kind: guided
- Cost: 3 turns, ~6 minutes, with F7.
- Notes: the matcher becomes code: skip `/api/auth/*`, framework assets and files with an extension. A middleware must return an `HttpResponse`, not a `Response` (F7).

## M5: `next-auth` (credentials + guest provider, JWT session) → a signed session cookie and auth endpoints
- Files: `app/(auth)/auth.ts`, `auth.config.ts`, `api/auth/[...nextauth]/route.ts`, `api/auth/guest/route.ts`, `actions.ts`, 6 `import type { Session | User } from "next-auth"`, `useSession`/`signOut` in 3 client files (12)
- Before: `NextAuth({ providers: [Credentials(...), Credentials({ id: "guest" })], callbacks: { jwt, session } })`, `auth()`, `signIn("guest")`, `getToken()`.
- After: `src/lib/auth/session.ts` (HMAC-signed cookie over `AUTH_SECRET`), `src/lib/auth/server.ts` (`auth()` reads the request from `tryContext()`, `authorizeCredentials()`), endpoints `GET /api/auth/guest`, `POST /api/auth/login|register|logout`, `GET /api/auth/session`; `src/lib/auth/client.tsx` (`SessionProvider` seeded by the root layout's loader, `useSession()`, `signOut()`).
- Kind: rewrite
- Cost: 6 turns, ~12 minutes, with F6.
- Notes: `auth()` keeps its name and shape (`{ user: { id, email, type } }`), so the 9 server call sites only change their import. The cookie name changes (not pinned by the oracle). Putnami's session API was not used (F6).

## M6: Server actions (`'use server'`) → endpoints and client functions of the same signature
- Files: `app/(chat)/actions.ts` (3 actions, 1 unused), `app/(auth)/actions.ts` (2), `artifacts/actions.ts` (1), `components/chat/sign-out-form.tsx` (unused, deleted) (4)
- Before: `export async function updateChatVisibility({ chatId, visibility }) { "use server"; ... }` called from client code.
- After: `POST /api/actions/update-chat-visibility` (the body of the action) and `src/lib/actions/chat.ts` exporting `updateChatVisibility({ chatId, visibility })` that posts to it; `login`/`register` keep the `(state, formData) => Promise<State>` signature for `useActionState`.
- Kind: guided
- Cost: 2 turns, ~5 minutes.
- Notes: a codemod can split each action into an endpoint plus a client stub with the same name; only the import path changes at call sites. `getSuggestions` reuses `GET /api/suggestions`.

## M7: `next/navigation`, `next/link`, `next/image`, `next/form` → `src/lib/next-compat/*` on `@putnami/web`
- Files: `next/navigation` in 7, `next/link` in 5, `next/image` in 1, `next/form` in 2 (15)
- Before: `import { usePathname, useRouter } from "next/navigation";`, `import Link from "next/link";`
- After: same names from `@/lib/next-compat/navigation` / `link` / `image`; `next/form` → a plain `<form action={fn}>` (React 19).
- Kind: mechanical (import swap) once the compat modules exist
- Cost: 2 turns, ~6 minutes.
- Notes: `usePathname()` must follow raw `window.history.pushState` (the app switches to `/chat/:id` that way; Next.js patches the History API): the compat patches `pushState`/`replaceState` and reads `window.location` through `useSyncExternalStore`, falling back to `useLocation()` on the server. `router.refresh()` → `window.location.reload()` (it must re-run the middleware, which redirects a signed-in user off `/login`). `Link` with an absolute URL stays an `<a>`.

## M8: `process.env.NEXT_PUBLIC_*` and `process.env` in client code → constants
- Files: `NEXT_PUBLIC_BASE_PATH` in 15 client files (29 sites), `process.env` in `lib/constants.ts`, `lib/ai/models.ts`
- Before: `` `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/history` ``
- After: `` `/api/history` `` (the demo base path is dropped); shared modules read `globalThis.process?.env?.[name]`.
- Kind: mechanical
- Cost: 1 turn, ~2 minutes.
- Notes: the browser bundle has no `process`; Next.js inlined these at build time.

## M9: `fetch(url, { next: { revalidate } })` → `cachedFetch(url, seconds)`
- Files: `lib/ai/models.ts` (3 sites)
- Before: `await fetch(url, { next: { revalidate: 86_400 } })`
- After: `await cachedFetch(url, 86_400)` (`src/lib/next-compat/cached-fetch.ts`, an in-memory TTL cache of successful GET bodies).
- Kind: mechanical
- Cost: 1 turn, ~2 minutes.

## M10: `@vercel/blob` `put` → `@putnami/storage` public bucket, file backend
- Files: `app/(chat)/api/files/upload/route.ts` (1)
- Before: `const data = await put(safeName, fileBuffer, { access: "public" }); return NextResponse.json(data);`
- After: `Bucket("uploads", { public: true, ... })`, `(await storage("uploads")).put(key, Buffer.from(buf), { contentType })`, `url` = `bucket.url(key)` made absolute; `storagePlugin()` and `storageServer()` in `main.ts`; `conf/.env.yaml` sets `storage.backend: file`.
- Kind: guided
- Cost: 2 turns, ~4 minutes.
- Notes: the response keeps `url`, `pathname`, `contentType` (what the client reads). `storageServer()` serves `/_storage/uploads/<key>`; the session middleware lets it through (a file path).

## M11: `@vercel/functions`, `botid`, `@vercel/otel`, `@vercel/analytics`, `after` → dropped or local
- Files: `api/chat/route.ts`, `lib/ai/prompts.ts`, `instrumentation.ts`, `instrumentation-client.ts`, `next.config.ts` (`withBotId`) (5)
- Before: `geolocation(request)`, `ipAddress(request)`, `checkBotId()`, `registerOTel(...)`, `createResumableStreamContext({ waitUntil: after })`
- After: `src/lib/request-info.ts` reads the same headers (`x-vercel-ip-*`, `x-forwarded-for`); BotID dropped (no equivalent outside Vercel); OpenTelemetry registration dropped (Putnami's `telemetry()` turns on with `OTEL_EXPORTER_OTLP_ENDPOINT`, not wired); `waitUntil` is a no-op that keeps the promise (Bun keeps running it). `@vercel/analytics` had no import.
- Kind: guided
- Cost: 1 turn, ~3 minutes.

## M12: App Router layouts, pages and server components → `layout()`, `page()`, `layout.loader.ts`
- Files: `app/layout.tsx`, `app/(chat)/layout.tsx`, `app/(auth)/layout.tsx`, 4 pages (7)
- Before: `export const metadata = {...}`, `async function SidebarShell() { const [session, cookieStore] = await Promise.all([auth(), cookies()]); ... }`, `<Script strategy="lazyOnload">`, `next/font/google`.
- After: `export default layout().render(function ChatLayout() { const { sidebarOpen } = useLoaderData(); ... <Outlet /> })` with `(chat)/layout.loader.ts` reading the `sidebar_state` cookie, root `layout.loader.ts` giving the session; `<Title>`, `<Meta>`, `<Script src>` of `@putnami/web`; route group layouts `(chat)` and `(auth)` nest as in Next.js (fixed after 0.7.1).
- Kind: guided
- Cost: 3 turns, ~8 minutes.
- Notes: a layout's loader is `layout.loader.ts`; a `loader.ts` beside a layout belongs to the index page, and the error says so clearly. The inline theme-color script moved to `public/theme-color.js` (the page CSP admits only nonce'd framework scripts). The Geist fonts were declared but no CSS read their variables: dropped. `metadataBase`/Open Graph images become `<Meta>` tags and files in `public/`. A CSP that allows `cdn.jsdelivr.net` (Pyodide) is passed to `react({ securityHeaders })`.

## M13: `tsx lib/db/migrate && next build` → migrations at server start
- Files: `lib/db/migrate.ts`, `package.json` (2)
- Before: the build script ran the migrations.
- After: `runMigrations()` exported, called from a plugin's `start()` in `main.ts`; still runnable alone (`bun src/lib/db/migrate.ts`, `import.meta.main`).
- Kind: guided
- Cost: 1 turn, ~2 minutes.
- Notes: a build must not touch the database (`owner.building`); the migrations folder is resolved from `import.meta.url`.

## M14: Dead `lib/ai/models.test.ts` → deleted
- Files: `lib/ai/models.test.ts` (1)
- Before: a mock-model module named `*.test.ts`, imported by nothing, importing `@/tests/prompts/utils` from the root test folder. Next.js never ran it (Playwright only matches `tests/e2e`).
- After: deleted. `bun test`, which `putnami test` runs, picks up every `*.test.ts` and failed on its import.
- Kind: mechanical
- Cost: 1 turn, 1 minute.
- Notes: an inventory should flag `*.test.ts` files that no runner of the old app ran.

## M15: `public/` served by Next.js → `staticFiles()`
- Files: `public/` (5 files) and the Open Graph images and favicon moved from `app/` (3)
- Before: served by Next.js without configuration.
- After: `.use(staticFiles())` in `main.ts`; the files live in `apps/chatbot/public/`.
- Kind: mechanical
- Cost: 1 turn, 3 minutes (F8).
- Notes: without it every file answers the not-found page; the oracle did not notice.

## M16: Drizzle migrations folder in the compiled executable
- Files: `lib/db/migrate.ts` (1)
- Before: `migrate(db, { migrationsFolder: "./lib/db/migrations" })`, run by the build from the repository root.
- After: the first of `MIGRATIONS_DIR`, the folder beside the module (`import.meta.url`), `src/lib/db/migrations` under the working directory, that holds `meta/_journal.json`.
- Kind: guided
- Cost: 1 turn, 2 minutes.
- Notes: `putnami build --compile` bundles the modules into one file (`/$bunfs/root/...`); data files beside them are not embedded. The executable starts from the project directory, as its `AGENTS.md` says.

## Notes on the oracle after the migration

- No test changed after the oracle commit (`git diff 6e9e619 -- tests playwright.config.ts` is empty). The root `package.json` gained a `dev` script (`putnami serve chatbot --port 3000`), so the oracle's default server command, `pnpm dev`, now starts the Putnami app.
- One app change was needed for an original test to pass reliably on the production build: the input autofocus no longer steals the focus (F9). It is a behavior fix, not a test change.

