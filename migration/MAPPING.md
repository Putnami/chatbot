# Mapping, phase A (canary rerun)

One entry per Next.js construct migrated. Kind: mechanical (a script could
do it), guided (a rule with a judgment), rewrite.

## M1: route handler returning the AI SDK UI message stream → `endpoint()` returning the `Response` as is
- Files: `app/(chat)/api/chat/route.ts` (1); proven first in a throwaway
  workspace (`putnami init web --channel canary`, CLI
  `0.7.2-20261218123356-e1086d477`).
- Before:
  ```ts
  export async function POST(request: Request) {
    ...
    return createUIMessageStreamResponse({ stream });
  }
  ```
- After (`src/api/chat/post.ts`, `api({ prefix: '/api' })` in `main.ts`):
  ```ts
  export default endpoint().handle(async (ctx) => {
    const body = await ctx.req.json();
    ...
    return createUIMessageStreamResponse({ stream });
  });
  ```
- Kind: mechanical
- Cost: 6 turns, ~3 min, most of it reading `AI.md`.
- Notes: spike result, 2026-12-18 14:00 UTC: **works**. `@putnami/application`
  documents "An `HttpResponse` or `Response`: sent as is", and it is: the
  answer keeps `Content-Type: text/event-stream`,
  `X-Vercel-Ai-Ui-Message-Stream: v1` and chunked transfer, the framework adds
  its security headers. `useChat` of `@ai-sdk/react`, in a `page()`, posts to
  `/api/chat` and renders the mock model's answer word by word (checked in
  Chromium). No CSRF token was needed on the endpoint (CSRF applies to
  `action()`). The 0.7.1 run needed a workaround here; with canary none.

## Oracle (characterization tests), before any migration change

Not a mapping entry; recorded here because phase B reuses it.

- The existing suite (`tests/e2e`, 23 tests) ran green on Next.js once
  Playwright was pointed at the pre-installed Chromium
  (`PLAYWRIGHT_CHROMIUM_PATH`; the project pins `@playwright/test` 1.61,
  whose own browser build is not installed).
- 47 characterization tests added, 70 in all, green on Next.js at
  2026-12-18 14:31 UTC: `session.test.ts` (guest session, middleware
  redirects), `auth-flow.test.ts` (register, sign in, sign out),
  `api-contract.test.ts` (status, body shape and ownership rules of every
  API route, upload), `stream-protocol.test.ts` (the UI message stream),
  `ui-flows.test.ts` (reload, sidebar navigation, vote, visibility, edit,
  delete, attachment, model cookie). Helpers in `tests/oracle.ts`.
- `playwright.config.ts` starts whatever `ORACLE_SERVER_COMMAND` names
  (`pnpm dev` by default), so the tests themselves do not change after the
  migration.
- Changes made to the Next.js app before the oracle, both for the test
  environment only:
  - `lib/ai/providers.ts`: under test, every chat model id now maps to the
    mock chat model. Before, `myProvider.languageModel("moonshotai/kimi-k2.5")`
    threw `NoSuchModelError` and every chat answered
    `{"type":"error","errorText":"Oops, an error occurred!"}`; the existing
    suite passed anyway because it only checks that some text appears.
  - `next.config.ts`: `images.remotePatterns` allows the host of
    `VERCEL_BLOB_API_URL`, the local Vercel Blob stand-in
    (`migration/oracle/vercel-blob-mock.mjs`) that the Next.js run of the
    upload tests uses.
- Facts the oracle found: the auth pages render no toaster, so a failed
  sign-in or sign-up shows no message (the tests pin "stays a guest"
  instead); the sidebar starts collapsed to icons, and the visibility
  selector only renders when it is expanded.
- `tests/e2e/model-selector.test.ts › can select a different model` is flaky
  on Next.js (2 failures in 4 full runs: the option re-renders while it is clicked).

## M2: workspace layout → pnpm workspace with one Putnami project, `apps/chatbot`
- Files: `package.json`, `pnpm-workspace.yaml`, `tsconfig.json`, `biome.jsonc`,
  `drizzle.config.ts`, `app/`, `components/`, `hooks/`, `lib/`,
  `artifacts/`, `public/` (the whole tree).
- Before: a single Next.js package at the root.
- After: `putnami init --extension typescript --project chatbot
  --project-path apps/chatbot --channel canary`, then `git mv components hooks
  lib artifacts apps/chatbot/src/`, `public/*` and the Open Graph images to
  `apps/chatbot/public/`; the root keeps the workspace, the Playwright oracle
  and its devDependencies; `pnpm-workspace.yaml` gets `packages: [apps/*]`
  and a `catalog:` of the `@putnami/*` versions (F2).
- Kind: guided
- Cost: 6 turns, 4 min (with the trial in a scratch copy).
- Notes: pnpm and its lockfile are kept; dependency versions are copied from
  the old root `package.json`, not re-resolved. The `@/*` alias becomes
  `"paths": { "@/*": ["./src/*"] }` in the project's `tsconfig.json`, so no
  import of the moved code changes. `tsconfig.json` of the project turns off
  `noImplicitReturns`, `noPropertyAccessFromIndexSignature` and
  `declaration`, turns on `allowJs` (F4). `biome.jsonc` paths gain `**/`
  and the `ultracite/biome/next` preset goes.

## M3: `app/**/route.ts` handlers → `src/api/**/route.ts` with `endpoint()` exports
- Files: 9 (`chat`, `chat/[id]/stream`, `document`, `files/upload`,
  `history`, `messages`, `models`, `suggestions`, `vote`).
- Before:
  ```ts
  export async function GET(request: Request) { ... }
  ```
- After:
  ```ts
  async function handleGET(request: Request) { ... } // body unchanged
  export const GET = endpoint().handle((ctx) => handleGET(ctx.req));
  ```
  with `api({ prefix: "/api" })` in `main.ts`, so the URLs do not change.
- Kind: mechanical (a 20-line script did all 9 files)
- Cost: 2 turns, 1 min.
- Notes: the handler bodies keep `Request` and `Response`: `ctx.req` is a
  standard `Request` and a returned `Response` is sent as is (M1). A handler
  without parameters is called without `ctx.req` (lint: unused parameter).
  `NextRequest.nextUrl.searchParams` → `new URL(request.url).searchParams`;
  `NextResponse.json` → `Response.json`. A shared non-route module beside a
  route (`schema.ts`) moved to `src/lib/` so the router does not see it.

## M4: request body over 1 MiB → `.maxBodySize()`
- Files: `app/(chat)/api/files/upload/route.ts` (1)
- Before: Next.js read the multipart body whatever its size; the route
  answers 400 "File size should be less than 5MB".
- After: `endpoint().maxBodySize(6 * 1024 * 1024).handle(...)`
- Kind: guided (find the routes whose own validation expects big bodies)
- Cost: part of M5.
- Notes: without it Putnami answers 413 before the handler, and the oracle's
  "PNG over 5 MB answers 400" fails. Rule for a codemod: any route that reads
  `formData()` or a file.

## M5: `@vercel/blob` `put()` → `@putnami/storage` bucket
- Files: `app/(chat)/api/files/upload/route.ts` (1), `next.config.ts` image
  hosts.
- Before:
  ```ts
  const data = await put(`${safeName}`, fileBuffer, { access: "public" });
  return NextResponse.json(data);
  ```
- After:
  ```ts
  export const FilesBucket = Bucket("files", { allowedMimeTypes: [...], maxFileSize: "5mb", public: true });
  const files = await storage("files");
  await files.put(safeName, Buffer.from(fileBuffer), { contentType: file.type });
  return Response.json({ contentType: file.type, pathname: safeName, url: files.url(safeName), ... });
  ```
  `storagePlugin()` and `storageServer()` in `main.ts`; `conf/.env.yaml`:
  `storage: { backend: file, dataDir: .data/storage }`.
- Kind: guided
- Cost: 2 turns, 1 min.
- Notes: the answer keeps the `PutBlobResult` shape the client reads (`url`,
  `pathname`, `contentType`). `url()` is a same-origin path
  (`/_storage/files/<key>`), so the CSP `img-src 'self'` covers previews.
  `storage.tokenSecret` is unset: only signed URLs need it.

## M6: `next-auth` (credentials and guest providers, JWT session) → Putnami cookie session
- Files: `app/(auth)/auth.ts`, `auth.config.ts`,
  `api/auth/[...nextauth]/route.ts` (3), plus 6 importers of `auth`/`Session`.
- Before:
  ```ts
  export const { handlers, auth, signIn, signOut } = NextAuth({ providers: [Credentials(...), Credentials({ id: "guest" })], ... });
  ```
- After (`src/lib/auth/index.ts`):
  ```ts
  export function auth(): Promise<Session | null> {
    const user = useSession<SessionUser>("user");
    return Promise.resolve(user ? { user } : null);
  }
  export function signInUser(user: SessionUser) { setSession("user", user); }
  export function signOut() { deleteSessionAll(); }
  ```
  `verifyCredentials()` keeps the `authorize()` body (bcrypt, dummy compare).
- Kind: rewrite (small)
- Cost: 3 turns, 2 min.
- Notes: keeping `auth()` async with the same `{ user: { id, email, type } }`
  shape left every route handler untouched. `@/app/(auth)/auth` imports
  become `@/lib/auth`; `import type { Session } from "next-auth"` becomes
  `@/lib/auth` (mechanical). The cookie needs `session.cookieSecret` (F7).

## M7: guest sign-in route → endpoint that sets the session and redirects
- Files: `app/(auth)/api/auth/guest/route.ts` (1)
- Before: `return signIn("guest", { redirect: true, redirectTo: redirectUrl });`
- After:
  ```ts
  if (await auth()) return redirect("/");
  await signInGuest();           // createGuestUser + setSession
  return redirect(redirectUrl);  // same open-redirect guard as before
  ```
- Kind: guided
- Cost: 1 turn.
- Notes: `redirect()` of `@putnami/application` throws; returning it reads
  like Next.js. The status is 302 (Next.js: 307); the oracle accepts any 3xx.

## M8: `proxy.ts` middleware → `HttpMiddleware` on `http().use()`
- Files: `proxy.ts` (1)
- Before: `export async function proxy(request: NextRequest)` with a
  `matcher` list, `getToken()` and `NextResponse.redirect`.
- After (`src/lib/auth/middleware.ts`):
  ```ts
  export const guestSessionMiddleware: HttpMiddleware = async (ctx, next) => {
    const { pathname } = new URL(ctx.req.url);
    if (pathname.startsWith("/ping")) return new HttpResponse("pong", { status: 200 });
    if (!isGuarded(pathname)) return next();
    const session = await auth();
    if (!session) return redirect(`/api/auth/guest?redirectUrl=${encodeURIComponent(pathname)}`);
    ...
  };
  // main.ts: application().use(http().use(guestSessionMiddleware))
  ```
- Kind: guided
- Cost: 2 turns.
- Notes: the matcher becomes an allow-list function (`/`, `/chat/*`,
  `/login`, `/register`, `/api/*` but `/api/auth*`); it must leave out the
  framework's own paths (client bundles, `/_storage/*`, and the `.data`
  requests of client navigation). A middleware must return an
  `HttpResponse`, not a `Response` (type error), unlike an endpoint.

## M9: auth server actions with `useActionState` → endpoints + client functions of the same signature
- Files: `app/(auth)/actions.ts` (1), used by `login/page.tsx`,
  `register/page.tsx`.
- Before: `"use server"; export const login = async (_: LoginActionState, formData: FormData) => { ... signIn("credentials", ...) }`
- After: `POST /api/auth/login` and `/api/auth/register` endpoints with the
  same body, answering `{ status }`; `src/lib/actions/auth.ts`:
  ```ts
  export function login(_: LoginActionState, formData: FormData) {
    return submit<LoginActionState>("/api/auth/login", formData);
  }
  ```
- Kind: guided
- Cost: 1 turn.
- Notes: the pages keep `useActionState(login, ...)` unchanged; only the
  import path changes. Putnami's `action()` was not used: it is bound to a
  page route and a `<Form>`, while these actions are called from client
  code. Their success path called `router.refresh()`, see M14.

## M10: other server actions → endpoints + `fetch` wrappers
- Files: `app/(chat)/actions.ts`, `artifacts/actions.ts` (2; 3 actions used,
  `saveChatModelAsCookie` was dead code), `sign-out-form.tsx` (unused,
  deleted).
- Before: `"use server"; export async function updateChatVisibility({ chatId, visibility }) { ... }`
- After: `POST /api/chat/visibility`, `POST /api/chat/trailing-messages`
  (same checks), and `src/lib/actions/chat.ts`:
  ```ts
  export function updateChatVisibility({ chatId, visibility }) {
    return post("/api/chat/visibility", { chatId, visibility });
  }
  ```
  `getSuggestions` reads the existing `GET /api/suggestions`.
- Kind: mechanical (one endpoint and one wrapper per action)
- Cost: 1 turn.
- Notes: call sites only change the import path.

## M11: root `app/layout.tsx` (metadata, fonts, providers, inline script) → `layout()` + `layout.loader.ts`
- Files: `app/layout.tsx` (1)
- Before: `export const metadata = {...}`, `next/font/google` Geist,
  `<html><head><script dangerouslySetInnerHTML>`, `<SessionProvider>` of
  `next-auth/react`.
- After:
  ```tsx
  export default layout().render(function RootLayout() {
    const { user } = useLoaderData<{ user: SessionUser | null }>();
    return (<><Title>...</Title><Meta .../><Script src="/theme-color.js" />
      <ThemeProvider ...><SessionProvider user={user}><TooltipProvider><Outlet /></TooltipProvider></SessionProvider></ThemeProvider></>);
  });
  ```
  and `layout.loader.ts` returning `{ user }` from `auth()`.
- Kind: guided
- Cost: 2 turns (plus F8).
- Notes: the framework renders `<html>`/`<body>`; metadata becomes
  `<Title>`/`<Meta>`; the theme-color inline script moves to
  `public/theme-color.js` (the CSP blocks inline scripts); Geist is dropped:
  the CSS never used `--font-geist`. `next-themes` stays (it does not import
  Next.js); its inline script is allowed by its CSP hash.

## M12: route group layout with an async server component → group `layout()` + `layout.loader.ts`
- Files: `app/(chat)/layout.tsx`, `app/(auth)/layout.tsx` (2)
- Before: `async function SidebarShell() { const [session, cookieStore] = await Promise.all([auth(), cookies()]); ... }` inside `<Suspense>`.
- After: `(chat)/layout.loader.ts` reads the `sidebar_state` cookie from
  `ctx.req.headers`; the layout reads it with `useLoaderData()` and the user
  from the session context; `{children}` → `<Outlet />`.
- Kind: guided
- Cost: 1 turn.
- Notes: group layouts now nest (the 0.7.1 run hit the opposite, F7 there);
  the `(chat)` layout keeps the chat across `/` and `/chat/:id` as in Next.js.
  The `Suspense` fallbacks are gone (the loader runs before render).

## M13: pages → `page().render()`
- Files: `(chat)/page.tsx`, `(chat)/chat/[id]/page.tsx`, `(auth)/login/page.tsx`,
  `(auth)/register/page.tsx` (4)
- Before: `export default function Page() { ... }` (`"use client"` on two)
- After: `export default page().render(function Page() { ... });`
- Kind: mechanical
- Cost: part of M11.

## M14: `next/navigation` → `src/lib/navigation.ts` on the Putnami router
- Files: 7 (`useRouter` in 5 components and 2 pages, `usePathname` in 2)
- Before: `import { useRouter, usePathname } from "next/navigation";`
- After: same names from `@/lib/navigation`: `usePathname()` follows
  `useLocation()` and also `history.pushState`/`replaceState` (patched to
  emit an event); `useRouter().push/replace` call `useNavigate()`, or move
  the address bar by hand when the router already believes it is there;
  `refresh()` reloads the page.
- Kind: guided
- Cost: 2 turns.
- Notes: the chat moves from `/` to `/chat/:id` with a raw
  `history.pushState`, which `next/navigation` observed and the Putnami
  router does not. `router.refresh()` re-ran the middleware in Next.js
  (a signed-in visitor on `/login` is sent home); a revalidation runs the
  loaders through `.data` requests, which the middleware does not redirect,
  so `refresh` reloads.

## M15: `next/link`, `next/image`, `next/form`, `next/script`
- Files: `next/link` 4 (2 in-app, 1 external, 1 auth layout + 2 pages),
  `next/image` 1, `next/form` 2, `next/script` 1.
- Before / After:
  - `import Link from "next/link"` → `import Link from "@/components/app-link"`
    (an anchor whose click calls `useRouter().push`, same `href` prop); the
    two external links → `<a>`.
  - `<Image src width height />` → `<img loading="lazy" ... />`.
  - `<Form action={fn}>` → `<form action={fn}>` (React 19).
  - `<Script strategy="lazyOnload" src=...>` → `<Script async src=...>` of
    `@putnami/web`, its host added to the CSP.
- Kind: mechanical
- Cost: 1 turn.
- Notes: Putnami's own `<Link to>` would do for most links, but not for the
  "/" link after a `pushState` (M14).

## M16: `next-auth/react` (`SessionProvider`, `useSession`, `signOut`) → local session context
- Files: `app/layout.tsx`, `login`/`register` pages, `sidebar-user-nav.tsx` (4)
- After: `src/lib/auth/client.tsx`: `SessionProvider` fed by the root
  layout's loader, `useSession()` returning `{ data, status, update }`,
  `signOut()` posting to `/api/auth/signout` then loading `redirectTo`.
- Kind: guided
- Cost: 1 turn.
- Notes: call sites only change the import path.

## M17: client-visible environment: `NEXT_PUBLIC_BASE_PATH`, `process.env` reads
- Files: 14 files with `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}`;
  `lib/constants.ts`, `lib/ai/models.ts`.
- Before: `` fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/vote`) ``
- After: `` fetch(`/api/vote`) ``; module-level `process.env.X` reads
  guarded with `typeof process === "undefined"` (F9).
- Kind: mechanical (sed) for the base path; guided for the guards.
- Cost: 1 turn.
- Notes: the base path only served the Vercel demo deployment (`IS_DEMO`),
  dropped with `next.config.ts`.

## M18: `fetch(url, { next: { revalidate } })` → in-memory cache
- Files: `lib/ai/models.ts` (3 calls)
- After: `fetchWithRevalidate(url, seconds)` in `src/lib/fetch-cache.ts`.
- Kind: mechanical
- Cost: 1 turn.
- Notes: without it, every `/api/models` and chat request fetched the AI
  Gateway's model list again.

## M19: Vercel and Next.js services
- Files: `@vercel/functions` (2), `botid` (2 + `instrumentation-client.ts`),
  `@vercel/otel` (`instrumentation.ts`), `@vercel/analytics` (no import),
  `next/server` `after` (1), `server-only` (2).
- After:
  - `geolocation()`/`ipAddress()` → `src/lib/request-info.ts`, which reads
    `x-forwarded-for` and the same geo headers;
  - `checkBotId()` dropped (no Putnami equivalent; the rate limit stays);
  - `registerOTel` dropped: Putnami's telemetry turns on with
    `OTEL_EXPORTER_OTLP_ENDPOINT`; `registerTelemetry` of the AI SDK was not
    re-registered;
  - `after` → a `waitUntil` that lets the promise run (resumable streams,
    only with Redis);
  - `import "server-only"` removed (it throws outside a React server build).
- Kind: guided
- Cost: 1 turn.

## M20: Tailwind 4 through PostCSS → `bun-plugin-tailwind`
- Files: `postcss.config.mjs` (deleted), `app/globals.css` (moved unchanged)
- After: devDependencies `tailwindcss` + `bun-plugin-tailwind`
  (`allowBuilds: { bun: false }`, F3); the root layout imports
  `./globals.css`.
- Kind: mechanical
- Cost: 0 extra turns: the CSS, its `@plugin`s and `@source` compiled as is.

## M21: build-time migrations and the start command
- Files: `package.json` `build` (`tsx lib/db/migrate && next build`),
  `lib/db/migrate.ts`, `drizzle.config.ts`.
- After: `migrate.ts` and `drizzle.config.ts` move into the project with
  their paths fixed; `migration/oracle/serve-putnami.sh` runs
  `bun src/lib/db/migrate.ts` then the compiled executable with
  `NODE_ENV=production PORT=3000`.
- Kind: guided
- Notes: Drizzle stays as is; Putnami's database plugin is not needed.

## M22: security headers
- Files: none in Next.js (no CSP was set).
- After: `react({ securityHeaders: { contentSecurityPolicy } })` in
  `main.ts`: the default policy plus jsDelivr (Pyodide), `https:` images and
  the hash of next-themes' inline script.
- Kind: guided
- Notes: Putnami's default CSP blocks inline scripts and third-party
  scripts; nonces cover the framework's own.

## M23: unit test of the project
- Files: the template's `test/app.test.ts`; `lib/ai/models.test.ts`
- After: `test/app.test.ts` checks `/ping` and the guest redirect through
  `createTestApp({ app })`; `lib/ai/models.test.ts`, which held no test and
  imported the root `tests/` helpers, is deleted (Bun runs every
  `*.test.ts`).
- Kind: guided
