# Mapping, phase A (third run with the `@putnami/next` tooling)

Each entry says whether `putnami next plan`/`migrate` produced it (tool),
or whether it was done by hand (manual), with the reason.

## M0: Oracle: what the characterization tests pin, and the test-side setup
- Files: `tests/e2e/contract.test.ts` (28 tests), `session.test.ts` (10), `stream.test.ts` (3), `upload.test.ts` (5), `flows.test.ts` (6), `tests/support/api.ts`, `tests/support/fake-blob-store.ts`, `tests/global-setup.ts`, `playwright.config.ts`
- Before: 23 tests (UI only; the chat tests passed on an error stream, see F3).
- After: 76 tests, green twice in a row on `next dev`.
- Kind: guided
- Cost: ~30 turns, 34 minutes (including F2 to F4).
- Notes: tests reach the app through HTTP and the browser only. Any 3xx counts as a redirect, `Location` is compared by path and query. The server command is `E2E_SERVER_COMMAND` (default `pnpm dev`). The blob store is a local stand-in started by `globalSetup`, reached by the Next.js app through `VERCEL_BLOB_API_URL`; a Putnami app with its own storage ignores it. Toasts on the auth pages never mount (no toaster in the `(auth)` layout): the tests pin the URL and the sidebar's user instead. The assistant message is saved with empty parts by the starting app: not pinned. The chat input's attachment preview is not pinned (next/image refuses the stand-in's host).

## M1: Streaming route handler (`/api/chat`, the AI SDK UI message stream) → endpoint returning the `Response` (tool)
- Files: `app/(chat)/api/chat/route.ts` (1)
- Before: `export async function POST(request: Request) { ... return createUIMessageStreamResponse({ stream, consumeSseStream }) }`
- After: `export async function handlePOST(request: Request) { /* unchanged */ }` and `export const POST = endpoint().handle((ctx) => handlePOST(ctx.req));`
- Kind: mechanical (`migrate` did it)
- Cost: 0 turns for the stream itself. Spike result, 2026-12-22T15:11Z: the first request to the migrated endpoint streamed `text/event-stream` with `x-vercel-ai-ui-message-stream: v1`, every text delta and `[DONE]`; `useChat` rendered it in the browser. No separate spike was needed: the tool moves the handler as is.
- Notes: by hand, `@vercel/functions` (`ipAddress`, `geolocation`) became `src/lib/request-info.ts` reading `x-forwarded-for` and the same geo headers; `after` of `next/server` (resumable streams' `waitUntil`) became a no-op, the server outliving the request; `botid`'s `checkBotId()` was dropped (no counterpart). `maxDuration` was dropped by the tool.

## M2: Other route handlers (10 routes, 17 methods) → `endpoint()` in `src/api/**/route.ts` (tool)
- Files: `app/(chat)/api/{history,document,vote,suggestions,messages,models,chat/[id]/stream,files/upload}/route.ts`, `app/(auth)/api/auth/guest/route.ts`
- Before: `export async function GET(request: NextRequest) { const { searchParams } = request.nextUrl; ... }`
- After: `export async function handleGET(request: Request) { const { searchParams } = new URL(request.url); ... }` / `export const GET = endpoint().handle((ctx) => handleGET(ctx.req));`, mounted by `api({ prefix: "/api" })` in `main.ts` (by hand: the tool says to).
- Kind: mechanical
- Cost: 1 turn (one loop of `migrate --apply` over the plan)
- Notes: `NextResponse.json` → `Response.json` done by the tool. The upload route needed `.maxBodySize(6 MiB)` by hand (the tool says so); the guest route was rewritten with the auth (M4).

## M3: `@vercel/blob` `put()` → public `Bucket` of `@putnami/storage`, file backend (manual)
- Files: `app/(chat)/api/files/upload/route.ts`
- Before: `const data = await put(safeName, fileBuffer, { access: "public" }); return NextResponse.json(data);`
- After: `await (await storage("files")).put(safeName, Buffer.from(fileBuffer), { contentType }); return Response.json({ contentType, pathname: safeName, url: files.url(safeName) });`, `Bucket("files", { public: true, allowedMimeTypes, maxFileSize: "5mb" })` in `src/lib/storage.ts`, `storagePlugin()` and `storageServer()` in `main.ts`, `storage: { backend: file, dataDir: .data/storage }` in `conf/.env.yaml`.
- Kind: guided
- Cost: 2 turns, 4 minutes
- Notes: `put()` wants a `Buffer`, `Blob` or stream: a `Uint8Array` fails the type check. Keep the answer shape the client reads (`url`, `pathname`, `contentType`).

## M4: next-auth (credentials + guest providers, JWT callbacks, `[...nextauth]` route) → Putnami cookie sessions (manual)
- Files: `app/(auth)/auth.ts`, `auth.config.ts`, `api/auth/[...nextauth]/route.ts`, `api/auth/guest/route.ts`, and 13 importers of `auth`, `Session`, `User`, `next-auth/react`
- Before: `export const { handlers, auth, signIn, signOut } = NextAuth({ ...authConfig, callbacks: { jwt, session }, providers: [Credentials(...), Credentials({ id: "guest" })] })`
- After: `src/lib/auth/index.ts`: `auth()` over `useSession("user")` with next-auth's signature, `signInUser()` (`setSession`), `signOut()` (`deleteSessionAll`), `verifyCredentials()` (the body of `authorize()`, with the dummy compare), `signInGuest()`; `src/lib/auth/client.tsx`: `SessionProvider` fed by the root layout's loader, `useSession()` returning `{ data, status, update }`, `signOut({ redirectTo })`; endpoints `api/auth/session` and `api/auth/signout`; `session.cookieSecret: ${AUTH_SECRET}` in `conf/.env.yaml`.
- Kind: rewrite (auth.md's recipe, followed as written)
- Cost: 3 turns, 8 minutes
- Notes: importers rewritten with one `sed` (`@/app/(auth)/auth`, `next-auth` → `@/lib/auth`, `next-auth/react` → `@/lib/auth/client`): a codemod could do it once `lib/auth` exists. `redirect()` of `@putnami/application` throws; use it in the guest route so the session cookie rides on the redirect.

## M5: Server actions (3 `"use server"` modules, 6 functions) → `POST` endpoints under `src/api/actions/` and client modules of the same signatures (manual)
- Files: `app/(auth)/actions.ts` (login, register), `app/(chat)/actions.ts` (deleteTrailingMessages, updateChatVisibility, saveChatModelAsCookie), `artifacts/actions.ts` (getSuggestions)
- Before: `"use server"; export const login = async (_: LoginActionState, formData: FormData) => { ... await signIn("credentials", ...) }`
- After: `src/api/actions/login/route.ts` (`endpoint().handle(...)`, `verifyCredentials` + `signInUser`), and `export const login = (_, formData) => callAction("login", formData)` with `src/lib/call-action.ts` (JSON array of the arguments, or the form when the last argument is a `FormData`).
- Kind: guided (mapping.md's rule; `migrate` copies the module unchanged and lists it)
- Cost: 2 turns, 6 minutes
- Notes: `saveChatModelAsCookie` had no caller: dropped. A thrown `Error` became a JSON error status that `callAction` rethrows. A codemod could generate the endpoint and the client stub from the exported signatures.

## M6: `proxy.ts` (middleware with a matcher) → `HttpMiddleware` registered with `http().use(proxy)` (manual)
- Files: `proxy.ts`
- Before: `export async function proxy(request: NextRequest) { ... const token = await getToken({ req, secret }); if (!token) return NextResponse.redirect(new URL(`/api/auth/guest?redirectUrl=...`, request.url)); ... }`, `config.matcher`
- After: `export const proxy: HttpMiddleware = async (ctx, next) => { ... if (!session) return redirect(`/api/auth/guest?redirectUrl=...`, 307); ... return next(); }`; the matcher became `matches(pathname)`: not `/_*` and no file extension (bundles, `/_storage/*`, `.data` requests, static files).
- Kind: guided
- Cost: 1 turn, 3 minutes
- Notes: the signed-in redirect away from `/login` and `/register` is repeated in `(auth)/layout.loader.ts`, since a revalidation after sign-in does not pass the middleware as a page load (middleware.md's trap).

## M7: Root layout and route-group layouts → `layout().render()` with `layout.loader.ts` (tool + manual)
- Files: `app/layout.tsx`, `app/(chat)/layout.tsx`, `app/(auth)/layout.tsx`
- Before: `<html lang="en"><head><script dangerouslySetInnerHTML={THEME_COLOR_SCRIPT} /></head><body><ThemeProvider><SessionProvider>...{children}`, and in `(chat)`: `const [session, cookieStore] = await Promise.all([auth(), cookies()])`
- After: `<Lang>en</Lang><Title>...</Title><Meta .../><Script src="/theme-color.js" />` and the providers around `<Outlet />`; `layout.loader.ts` returns `{ user }` (root) and `{ user, isCollapsed }` (chat, parsing the `cookie` header).
- Kind: guided. The tool wrapped `(auth)/layout.tsx` fully and the `(chat)` layout's shell; the root layout's `<html>`, `metadata`, `next/font` and the server reads were by hand.
- Cost: 2 turns, 5 minutes
- Notes: `next/font/google` (Geist) dropped: no CSS rule reads `--font-geist`. The inline theme-color script moved to `public/theme-color.js` (CSP). `opengraph-image.png`, `twitter-image.png`, `favicon.ico` moved to `public/` with `og:image`/`twitter:image` metas.

## M8: Pages, `next/link`, `next/navigation`, `next/image`, `next/script` (tool)
- Files: 4 pages, 9 modules with `next/link` or `next/navigation`, 1 `next/image`, 1 `next/script`
- Before: `import Link from "next/link"; <Link href="/">`, `import { useRouter } from "next/navigation"`
- After: `import { Link } from "@putnami/web"; <Link to="/">`, `import { useRouter } from "@/lib/navigation"` (written once by the tool over `useNavigate`/`useLocation`/`useRevalidator`)
- Kind: mechanical
- Cost: 0 turns, except the `pushState` gap (F9).

## M9: `next.config` and build settings (manual)
- Files: `next.config.ts`, `postcss.config.mjs`, `tsconfig.json`, `app/globals.css`
- Before: `images.remotePatterns`, `reactCompiler`, `basePath` and `env.NEXT_PUBLIC_BASE_PATH`; Tailwind through `@tailwindcss/postcss`.
- After: `images` and `reactCompiler` dropped (no counterpart); `NEXT_PUBLIC_BASE_PATH: ""` under `putnami.react.public` in `conf/.env.yaml`, so its 30 reads stay as written; `tailwindcss` and `bun-plugin-tailwind` added with `putnami deps add`, the `@source` path of `globals.css` re-rooted (`../../node_modules`), `katex`, `tailwindcss-animate`, `@tailwindcss/typography` added (CSS imports: the tool adds the packages code imports, not those CSS imports); `noPropertyAccessFromIndexSignature` and `noImplicitReturns` off, `allowJs` on; `@types/react` 19 pinned by `overrides` in `pnpm-workspace.yaml` (F8); 4 React 19 `RefObject` and `typeof fetch` type fixes.
- Kind: guided
- Cost: 4 turns, 8 minutes

## M10: Oracle changes after the oracle commit (two, both logged)
- Files: `tests/e2e/flows.test.ts` ("deletes a chat from the history"), `tests/e2e/api.test.ts` ("shows stop button during generation")
- Before / After: the first pinned the sidebar list right after a deletion, which the app's own refetch race broke one run in three on Next.js: it now pins the list after a reload, once the API confirms the deletion (changed on Next.js, before any migration change). The second checked the stop button within a 170 ms window on Putnami: the test now holds the answer back one second with `page.route`, so it pins what a user sees while an answer is pending, not the server's speed.
- Kind: guided
- Cost: see F12.
- Notes: both pin a duration, not a behavior; the brief and the skill allow such a change, said in the commit.

## M11: Finish: the Next.js app, its scripts, its hooks and the extension removed (manual)
- Files: `apps/chatbot/` (whole), `.husky/`, root `package.json`, `pnpm-workspace.yaml`, `putnami.workspace.json`
- Before: root scripts `pnpm --dir apps/chatbot run <script>`; `lint-staged` + Husky in the app; `instrumentation.ts` (`@vercel/otel`, AI SDK telemetry) and `instrumentation-client.ts` (`botid`); `lib/db/migrate.ts` run by the build script.
- After: root scripts `putnami serve web`, `putnami build --projects web --types --compile`, `start` runs the executable from `apps/web` with `NODE_ENV=production`; the Drizzle migrations run in a plugin's `migrate()` hook before the server starts (`src/lib/db/migrate.ts`), the migrations folder read from the project folder; `drizzle.config.ts` and the `db:*` scripts moved to `apps/web`; `putnami extensions remove @putnami/next`; `apps/chatbot` removed from the workspace `includes` by hand.
- Kind: guided
- Cost: 3 turns, 6 minutes
- Notes: instrumentation dropped: Putnami's telemetry turns on with `OTEL_EXPORTER_OTLP_ENDPOINT`; the AI SDK's own OpenTelemetry registration was not carried over. `lib/ai/models.test.ts` was no test (mock models no module imports): dropped. Husky and lint-staged dropped with the app: `putnami lint` formats and checks. `putnami extensions remove` left `apps/chatbot` in `putnami.workspace.json` `includes`.
