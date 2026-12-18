# Mapping, Next.js to Putnami TypeScript

One entry per Next.js construct migrated, the main input of the migration
tooling of phase B.

## M1: Route handler returning the AI SDK UI message stream → `endpoint()` returning an `HttpResponse` over the stream
- Files: `app/(chat)/api/chat/route.ts` (1; the same shape in
  `app/(chat)/api/chat/[id]/stream/route.ts`)
- Before:
  ```ts
  export async function POST(request: Request) {
    const stream = createUIMessageStream({ execute: ... });
    return createUIMessageStreamResponse({ stream });
  }
  ```
- After:
  ```ts
  // src/api/chat/post.ts, mounted by api({ prefix: '/api' })
  export default endpoint().handle(async (ctx) => {
    const body = await ctx.req.json();
    const stream = createUIMessageStream({ execute: ... });
    return toHttpResponse(createUIMessageStreamResponse({ stream }));
  });
  // toHttpResponse: new HttpResponse(res.body, { status, statusText, headers })
  ```
- Kind: mechanical (wrap every returned `Response` in `toHttpResponse`)
- Cost: spike, ~8 turns, 12 minutes, including learning the framework.
- Notes: spike result, 22:36 UTC: **works**. In a throwaway workspace
  (`putnami init web`), an endpoint served the stream of `streamText` on the
  mock model; `curl` read `text/event-stream` frames chunk by chunk with
  `x-vercel-ai-ui-message-stream: v1` kept, and `useChat` of `@ai-sdk/react`
  in a Putnami `page()` rendered the partial texts (`Hello! How can `,
  `Hello! How can I help `, ...) then `status=ready`. Trap: returning the
  `Response` itself is not a type error and answers `{}` (F2). The framework's
  own `Stream()` (SSE) needs `Accept: text/event-stream` and `ctx.send()`; it
  is not the AI SDK protocol, so the raw stream is the right mapping.

## Notes on the oracle (before any migration change)

Changes made to the Next.js app and its test setup before the "oracle"
commit, so that the oracle runs green on it locally:

- `lib/ai/providers.ts`: under test, every chat model id resolves to the mock
  chat model (F5). Without it, every chat answer was an error.
- `next.config.ts`: `images.remotePatterns` admits the host of
  `VERCEL_BLOB_API_URL` when set, so that `next/image` shows a file served by
  the local stand-in for Vercel Blob.
- `playwright.config.ts`: `PLAYWRIGHT_CHROMIUM_PATH` picks the browser,
  `E2E_SERVER_COMMAND` picks the server command (default `pnpm dev`), and a
  second web server, `tests/support/fake-blob-server.mjs`, stands in for the
  Vercel Blob API (`VERCEL_BLOB_API_URL`) so that uploads work without a
  Vercel account. The migrated app ignores both variables.
- The characterization tests (`tests/e2e/contract-*.test.ts`) know nothing of
  Next.js: they reach the app through HTTP and the browser only, read the
  database only to insert suggestions (no route creates them without a
  tool-calling model), and do not depend on cookie names or redirect status
  codes (any 3xx is a redirect; the target's path and query are compared).
- The auth pages (`/login`, `/register`) mount no `Toaster` in the Next.js
  app: their toasts ("Invalid credentials!", "Account created!") are never
  shown. The tests pin what a user sees instead: the URL stays, the session
  stays a guest's.
- Oracle green on Next.js at 23:15 UTC: 71 passed (23 of the existing suite,
  48 characterization tests), in 2.3 minutes, with
  `PLAYWRIGHT=True PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm exec playwright test`
  against `pnpm dev` and a local PostgreSQL 16 (`POSTGRES_URL` in `.env.local`).
  No Redis: the app runs without it (resumable streams and the IP rate limit
  are off), and no test needs it.
- One fix after the first oracle commit, before any migration change: the
  sidebar deletion test read `/api/history` right after the optimistic
  "Chat deleted" toast, a race; it now polls. The oracle is the commit
  "migration: oracle, fix a race in the sidebar deletion test".

## M2: Repository layout → Putnami workspace with one project
- Files: the repository root (`app/`, `components/`, `hooks/`, `lib/`,
  `artifacts/`, `public/`, `package.json`, `tsconfig.json`, `pnpm-*.yaml`)
- Before: a Next.js app at the root, pnpm, `@/*` → `./*`.
- After: `putnami init --extension typescript`, then
  `putnami projects create chatbot --template typescript-web --path apps/chatbot`;
  `git mv components hooks lib artifacts apps/chatbot/src/`,
  `git mv public apps/chatbot/public`; the template's examples removed; the
  root `package.json` is the Bun workspace root (`workspaces: ["apps/*"]`,
  the test runner's dependencies: Playwright, postgres, dotenv, ai, date-fns);
  the app's dependencies go to `apps/chatbot/package.json`; `@/*` → `./src/*`
  in `apps/chatbot/tsconfig.json`. `tests/` stays at the root.
- Kind: mechanical
- Cost: ~8 turns, 15 minutes.
- Notes: order: init, create the project, move, then rewrite the manifests,
  then `putnami install`. Pin each dependency to the version of the old
  lockfile (F9). The root `tsconfig.json` is the template's (strict flags,
  `types: ["bun"]`); the project relaxes `noPropertyAccessFromIndexSignature`
  and `noImplicitReturns` (F3) and the root gains `DOM.Iterable` (F8).
  `@types/react` must be 19 (`useActionState`, `useFormStatus`): the Next.js
  app resolved 18.3 and got the React 19 types through `next`; three
  `RefObject` casts and one `useRef(undefined)` follow. The Bun isolated linker
  puts packages under `apps/chatbot/node_modules`: a CSS `@source` path into
  `node_modules` changes (`../../node_modules/streamdown/...`).

## M3: `app/**/route.ts` route handlers → `src/api/**/route.ts` with named exports wrapped in `fetchHandler`
- Files: 10 (`app/(chat)/api/{chat,chat/[id]/stream,document,files/upload,history,messages,models,suggestions,vote}/route.ts`, `app/(auth)/api/auth/guest/route.ts`)
- Before:
  ```ts
  export async function GET(request: NextRequest) {
    const { searchParams } = request.nextUrl;
    ...
    return NextResponse.json(chats);
  }
  ```
- After:
  ```ts
  export const GET = fetchHandler(async (request: Request) => {
    const { searchParams } = new URL(request.url);
    ...
    return Response.json(chats);
  });
  ```
  `fetchHandler(handler, { maxBodySize? })` (`src/lib/http/fetch-handler.ts`)
  is `endpoint().handle(ctx => toHttpResponse(await handler(ctx.req)))`;
  `api({ prefix: "/api" })` mounts `src/api/` under `/api`.
- Kind: mechanical (the codemod is
  `migration/tools/codemod-routes.py`: `export async function M(req)` →
  `export const M = fetchHandler(async (req: Request) =>`, the closing `}` →
  `});`, `NextResponse.json` → `Response.json`, `request.nextUrl` →
  `new URL(request.url)`, the `next/server` import dropped)
- Cost: ~3 turns, 6 minutes for the ten files.
- Notes: Putnami's `route.ts` takes named exports `GET`, `POST`, `PUT`,
  `PATCH`, `DELETE`, which is the Next.js shape. The default body limit is
  1 MiB: the upload route needs `{ maxBodySize: 10 MiB }` to answer its own
  "File size should be less than 5MB" for a 5 MB file instead of a 413. API
  routes are exempt from CSRF. The handler body keeps its Fetch API types.

## M4: `NextResponse.redirect(new URL(...))` and auth redirects → a 307 `Response` with a relative `Location`
- Files: 2 (`app/(auth)/api/auth/guest/route.ts`, `proxy.ts`)
- Before: `return NextResponse.redirect(new URL(\`${base}/\`, request.url));`
- After: `return new Response(null, { headers: { location: "/" }, status: 307 });`
- Kind: mechanical
- Cost: in M3.
- Notes: Next.js answers an absolute `Location`; the oracle compares the
  path and query only.

## M5: next-auth (credentials and guest providers, JWT session) → cookie sessions of `@putnami/application`
- Files: 6 (`app/(auth)/auth.ts`, `auth.config.ts`, `api/auth/[...nextauth]/route.ts`, `api/auth/guest/route.ts`, `actions.ts`, `proxy.ts`) and 9 importers of `auth()` or of the types
- Before:
  ```ts
  export const { handlers, auth, signIn, signOut } = NextAuth({ ...authConfig, providers: [Credentials(...), Credentials({ id: "guest", ... })] });
  const session = await auth();           // in a route
  await signIn("guest", { redirect: true, redirectTo });
  ```
- After:
  ```ts
  // src/lib/auth/server.ts
  export function auth() { const user = useSession<SessionUser>("user"); return Promise.resolve(user ? { user } : null); }
  export function signInAs(user) { setSession("user", user); }
  export function signOut() { deleteSession("user"); }
  export async function authorizeCredentials(email, password) { /* the authorize() body */ }
  export async function signInGuest() { /* createGuestUser(), signInAs() */ }
  ```
  `conf/.env.yaml`: `session.cookieSecret: ${SESSION_COOKIE_SECRET}`, derived
  from `AUTH_SECRET` (F10). `import type { Session, User } from "next-auth"` →
  `@/lib/auth/types`. `GET /api/auth/session` and `POST /api/auth/signout` are
  two small endpoints.
- Kind: rewrite (once per auth setup; the call sites are mechanical:
  `from "@/app/(auth)/auth"` → `from "@/lib/auth/server"`)
- Cost: ~6 turns, 12 minutes.
- Notes: the session is an encrypted cookie named `session` holding
  `{ id, email, type }`, as the next-auth JWT did; `auth()` keeps its async
  signature so that no call site changes. `useSession()` of Putnami reads the
  request context, so it works in endpoints, loaders and middleware alike.
  The cookie names differ from next-auth's (`authjs.session-token`); the
  oracle does not depend on them.

## M6: `next-auth/react` (`SessionProvider`, `useSession`, `signOut`) → a client session context fed by the root layout's loader
- Files: 4 (`app/layout.tsx`, `login/page.tsx`, `register/page.tsx`, `components/chat/sidebar-user-nav.tsx`)
- Before: `import { signOut, useSession } from "next-auth/react";`
- After: `import { signOut, useSession } from "@/lib/auth/client";` — the same
  names and shapes (`{ data, status, update }`), the initial session from
  `src/app/layout.loader.ts`, `update()` re-reads `GET /api/auth/session`,
  `signOut({ redirectTo })` posts `/api/auth/signout` then loads `redirectTo`.
- Kind: mechanical at the call sites (import path), rewrite of the module once
- Cost: in M5.
- Notes: next-auth's provider fetched the session after hydration (status
  `loading` first); the loader makes it available at the first render.

## M7: `proxy.ts` (middleware with a matcher) → an `http()` middleware
- Files: 1 (`proxy.ts`)
- Before: `export async function proxy(request: NextRequest) { ... }` with
  `config.matcher`; `getToken()` of `next-auth/jwt`.
- After: `src/server/session-gate.ts`, `http().use(sessionGate)` in
  `src/main.ts`; the matcher becomes a test on the path name (`/ping`, then
  `/api/auth` passes, then `/api/*` and the page paths are gated); `getToken`
  becomes `auth()` (M5).
- Kind: guided (the matcher of Next.js also matched every public file;
  Putnami serves its assets and `/_storage/` outside the gate)
- Cost: ~2 turns, 5 minutes.
- Notes: `next()` returns the response, so the middleware can also rewrite
  headers on the way out (used for the CSP, F12).

## M8: Server actions (`"use server"`) called from client components → `POST /api/actions/<name>` endpoints and client stubs with the same signature
- Files: 3 modules, 6 actions (`app/(chat)/actions.ts`: `deleteTrailingMessages`, `updateChatVisibility`, `saveChatModelAsCookie` (unused, dropped); `artifacts/actions.ts`: `getSuggestions`; `app/(auth)/actions.ts`: `login`, `register`), 5 call sites
- Before:
  ```ts
  "use server";
  export async function updateChatVisibility({ chatId, visibility }) { ... }
  ```
- After:
  ```ts
  // src/server/chat-actions.ts: the same function, without "use server"
  // src/api/actions/update-chat-visibility/post.ts
  export default serverActionEndpoint(updateChatVisibility);
  // src/lib/actions/chat.ts: what the client imports
  export function updateChatVisibility(args) { return callServerAction("update-chat-visibility", args); }
  ```
  An action taking `(prevState, formData)` (login, register with
  `useActionState`) posts the `FormData` itself.
- Kind: mechanical (one endpoint and one stub per exported action; the call
  sites change their import path only)
- Cost: ~3 turns, 8 minutes.
- Notes: a thrown error answers 500 `{ error }` and the stub rejects with it,
  as an action's promise did. The action module moves out of the client's
  reach (`src/server/`); the stub keeps the old path where the client imported
  it (`app/(auth)/actions.ts`, `artifacts/actions.ts`) so pages do not change.
  Putnami's own `action()` is a form POST to a page; it fits
  `<form action>`, not an imported function called from an event handler.

## M9: Root `app/layout.tsx` (html, metadata, viewport, fonts, providers) → `layout().render()` with `<Lang>`, `<Title>`, `<Meta>`
- Files: 1
- Before: `export const metadata: Metadata = { title, description, metadataBase }`,
  `<html lang="en" className={geist.variable}>`, `<body className="antialiased">`,
  an inline `<script>` in `<head>`.
- After: `<Lang>en</Lang>`, `<Title>`, `<Meta name="description">`,
  `<Meta name="viewport">`, `og:image` and `twitter:image` metas pointing at
  `public/opengraph-image.png` and `public/twitter-image.png`; the body class
  on a wrapper `<div className="antialiased">`; the inline theme-color script
  as a `useEffect` component.
- Kind: guided
- Cost: ~2 turns, 5 minutes.
- Notes: Putnami renders `<html>`, `<head>`, `<body>`: a layout renders their
  content only. The Geist font variables were set by `next/font/google` but
  `globals.css` never reads them: dropped (M15). `opengraph-image.png` and
  `twitter-image.png` beside a page are a Next.js file convention; they become
  public files and metas.

## M10: Route group layouts `(auth)/layout.tsx`, `(chat)/layout.tsx` → shells chosen by the root layout
- Files: 2 layouts, 2 server reads (`cookies()`, `auth()` in `(chat)/layout.tsx`)
- Before: `export default function Layout({ children }) { ... }` in each group;
  an async server component reading `cookies()` and `auth()`.
- After: `components/shells/{auth,chat}-layout.tsx` take `children`; the
  root layout renders `<AuthLayout>` for `/login` and `/register`,
  `<ChatLayout>` otherwise; the server reads move to
  `src/app/layout.loader.ts` (`isCollapsed` from the `sidebar_state` cookie,
  the session).
- Kind: guided (forced by F7)
- Cost: ~5 turns, 10 minutes, with F7.
- Notes: once F7 is fixed, the group layouts map one to one to
  `layout().render()` and a `layout.loader.ts` each.

## M11: Pages (`export default function Page()`) → `page().render(function Page() {...})`
- Files: 4 (`(chat)/page.tsx`, `(chat)/chat/[id]/page.tsx`, `(auth)/login/page.tsx`, `(auth)/register/page.tsx`)
- Before: `export default function Page() { ... }`
- After: `export default page().render(function Page() { ... });`
- Kind: mechanical
- Cost: 1 turn.
- Notes: the chat pages render `null`: the chat lives in the layout and
  reads the chat id from the URL, so the `[id]` route only has to exist.

## M12: `next/navigation` (`useRouter`, `usePathname`) → `@/lib/compat/navigation` on the router of `@putnami/web`
- Files: 8
- Before: `import { usePathname, useRouter } from "next/navigation";`
- After: `import { usePathname, useRouter } from "@/lib/compat/navigation";`
  (`push`/`replace` → `useNavigate()`, `refresh` → `location.reload()`,
  `usePathname` → `useLocation()` plus the app's own `history.pushState`)
- Kind: mechanical (import path), with one shim module
- Cost: ~2 turns, 5 minutes.
- Notes: trap: Next.js syncs `usePathname()` with `window.history.pushState`
  calls the app makes itself (this app does, to show `/chat/:id` without a
  navigation); the router of Putnami does not see them. The shim patches
  `pushState`/`replaceState` to emit an event and reads
  `window.location.pathname` through `useSyncExternalStore`. `router.refresh()`
  after a sign-in re-ran the middleware: a reload does the same.

## M13: `next/link`, `next/image`, `next/form` → shim `Link`, plain `<img>`, plain `<form>`
- Files: 6 (`next/link` 5, `next/image` 1), 2 (`next/form`)
- Before: `<Link href="/register">`, `<Image src={url} fill />`, `<Form action={fn}>`
- After: `@/lib/compat/link` maps `href` to `to` of `@putnami/web`'s `Link`;
  `@/lib/compat/image` renders an `<img>` (no optimizer); `<form action={fn}>`
  (React 19 form actions).
- Kind: mechanical
- Cost: 1 turn.
- Notes: `components/chat/sign-out-form.tsx` (a server-action form) was
  unused and removed.

## M14: `process.env.NEXT_PUBLIC_BASE_PATH` and other `process.env` reads in client code → removed / `@/lib/env`
- Files: 11 (27 occurrences of the base path), 3 (other reads)
- Before: `` fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/history`) ``
- After: `` fetch(`/api/history`) ``; `process.env.X` → `env.X` with
  `import { env } from "@/lib/env"` in modules the client imports.
- Kind: mechanical
- Cost: 1 turn, plus F11.
- Notes: the base path existed for the demo deployment (`IS_DEMO=1` →
  `/demo`), not migrated. A codemod must find every module reachable from a
  client component: here `lib/constants.ts`, `lib/ai/models.ts`,
  `components/chat/shell.tsx`.

## M15: Vercel and Next.js services → Putnami or nothing
- Files: `@vercel/blob` 1, `@vercel/functions` 2, `after` (`next/server`) 1,
  `botid` 2 (`instrumentation-client.ts`, chat route), `@vercel/otel` 1
  (`instrumentation.ts`), `@vercel/analytics` 0 (dependency only),
  `next/font` 1, `next/script` 1, `server-only` 1, `next.config.ts` 1
- Before / After:
  - `put(name, bytes, { access: "public" })` → `putAttachment()` on a public
    `Bucket("attachments")` of `@putnami/storage` (file backend,
    `storagePlugin()` and `storageServer()`, served at
    `/_storage/attachments/<key>`), answering the same `{ url, pathname, contentType, ... }`.
  - `geolocation(request)`, `ipAddress(request)` → `@/lib/http/request`, the
    same reads of the `x-vercel-ip-*` and `x-forwarded-for` headers.
  - `createResumableStreamContext({ waitUntil: after })` →
    `waitUntil: () => undefined` (a long-running server keeps the promise).
  - `checkBotId()` → dropped (no equivalent; the route answered 403 to bots).
  - `registerOTel()` → dropped; `telemetry()` of Putnami is on when
    `OTEL_EXPORTER_OTLP_ENDPOINT` is set (not wired: nothing tests it).
  - `next/font/google` (Geist) → dropped: the CSS never used the variables.
  - `<Script src=pyodide strategy="lazyOnload">` → a `useEffect` that appends
    the script after `load`.
  - `import "server-only"` → removed: in Bun, without the `react-server`
    condition, the package throws when imported.
  - `next.config.ts`: `images.remotePatterns` (no optimizer), `reactCompiler`
    (no Babel plugin in Bun's build), `poweredByHeader`, the demo `basePath`,
    experimental flags → dropped.
- Kind: guided
- Cost: ~4 turns, 10 minutes.
- Notes: Vercel Blob added a random suffix to the name; the storage key is
  `<uuid>/<name>` and `pathname` the name. The URL is made absolute from the
  request origin because the chat schema validates `z.url()`.

## M16: `fetch(url, { next: { revalidate } })` → `fetchWithRevalidate(url, seconds)`
- Files: 1 (`lib/ai/models.ts`, 3 calls)
- Before: `await fetch(url, { next: { revalidate: 86_400 } })`
- After: `await fetchWithRevalidate(url, 86_400)` (`src/lib/cached-fetch.ts`,
  an in-memory TTL cache of successful answers)
- Kind: mechanical
- Cost: 1 turn.
- Notes: without it each chat request would fetch the gateway's model list.

## M17: Build-time migrations (`tsx lib/db/migrate && next build`) → a plugin with a `migrate()` hook
- Files: `package.json` (build script), `lib/db/migrate.ts` (kept as a script)
- After: `src/server/migrations.ts`, `databaseMigrations()` in `src/main.ts`:
  Drizzle's `migrate()` on `POSTGRES_URL` before the server listens.
- Kind: guided
- Cost: 1 turn.
- Notes: Drizzle stays (out of scope); no `@putnami/database` needed. The
  migrations folder is read from the working directory (the project
  directory under `putnami serve` and for the executable).

## M18: `app/(chat)/layout.tsx` server-rendered shell → mounted after hydration
- Files: 1 (`app/layout.tsx` of the migrated app)
- Before: the Next.js layout streamed `SidebarShell` inside
  `<Suspense fallback={<div className="flex h-dvh bg-sidebar" />}>`
  (`cacheComponents` on): the static shell first, the chat after; hydration
  done by `load`.
- After: the server renders `<div className="flex h-dvh bg-sidebar" />`, the
  client mounts `<ChatLayout>` once hydrated; the auth pages render on the
  server but stay hidden until hydrated; the page takes pointer events 200 ms
  after hydration.
- Kind: guided (forced by F15)
- Cost: in F15.
- Notes: without it, the existing suite's model selector tests failed one run
  in two. Remove it once pages hydrate before `load`.

## M19: Package manager pnpm → Bun, with the pnpm resolutions kept
- Files: `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `package.json`, `.husky/`
- Before: pnpm 12, `pnpm-lock.yaml`, husky + lint-staged running
  `ultracite fix` on commit.
- After: Bun (the workspace's `packageManager`), `bun.lock`; root
  `package.json` `overrides` pin every package the pnpm lockfile resolved to a
  single version and that the tree still holds (522 entries, generated); the
  direct dependencies are pinned to their resolved versions. Husky and
  lint-staged dropped (their hook called `corepack pnpm`); `putnami lint`
  replaces them.
- Kind: mechanical (a script reads `pnpm-lock.yaml`; see F9, F13)
- Cost: ~15 turns, 30 minutes with F9 and F13.
- Notes: do it before the first install, and wipe `node_modules` after any
  change of the overrides: the `.bun` store keeps earlier versions.

## Notes on the oracle after the migration

- `tests/e2e/api.test.ts`, "shows stop button during generation", changed
  once (00:12 UTC): the stop button shows while the chat request has not sent
  its first byte (`status === "submitted"`). Under `next dev` that took
  several hundred milliseconds; the Putnami executable sends the first chunk
  (`data-waiting-status`) within ~80 ms of the click, and the button showed
  for ~70 ms, between two polls of `toBeVisible`. No user sees a fixed
  duration there: the test now delays `/api/chat` by one second with
  `page.route`, as a slow model would, and asserts the same thing. A first
  attempt that slowed the mock model changed nothing (the waiting status is
  sent before the model runs) and was reverted.
- No other test changed since the oracle commit.
- Oracle green on Putnami at 00:26 UTC: 71 passed, three runs in a row,
  against the production executable
  (`putnami build --projects chatbot --types --compile`, started from
  `apps/chatbot` with `NODE_ENV=production PORT=3000`).

## M20: Lint setup (Biome via ultracite, husky) → `putnami lint` with the app's Biome config
- Files: `biome.jsonc`, `.husky/pre-commit`, `package.json` (`lint-staged`)
- Before: `ultracite check` / `fix`, run on commit by husky and lint-staged.
- After: the app's config becomes the root `biome.json` (the one
  `putnami init` wrote is dropped), with its `files.includes` re-rooted under
  `apps/chatbot/src/`, the generated `apps/chatbot/schema` and
  `apps/chatbot/infra` excluded and `css.parser.tailwindDirectives` on;
  `putnami lint` runs it.
- Kind: mechanical
- Cost: in F16.
- Notes: run `putnami lint --no-fix` first: `--fix` is the default.

## Order of work a tool should follow

1. Pin versions: read the old lockfile, pin direct dependencies, generate
   `overrides` (M19) — before the first install.
2. Workspace and project, moves, manifests, tsconfig (M2).
3. Lint config (M20) before the first `putnami lint`.
4. Codemods: route handlers (M3, M4), `next/*` imports (M12, M13), base path
   and client `process.env` (M14), `fetch` cache (M16), pages (M11).
5. Guided rewrites: auth (M5, M6, M7), server actions (M8), layouts and
   metadata (M9, M10, M18), services (M15), migrations (M17).
6. Build (`tsc --noEmit` first: F8), serve, oracle.
