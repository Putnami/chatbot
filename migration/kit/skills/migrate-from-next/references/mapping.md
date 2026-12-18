# Mapping, Next.js App Router to Putnami TypeScript

One entry per construct. `M*` entries come from the first migration done by
hand; `X*` entries were added for constructs it did not meet, from the
Putnami documentation, and are less proven. Kind: **mechanical** (a codemod
or the layout does it), **guided** (a rule below, applied by you),
**rewrite** (a module written once per app from a template).

| Entry | Construct | Kind | Kit |
|---|---|---|---|
| M1 | Route handler returning a Fetch stream (SSE, AI SDK UI message stream) | mechanical | codemod `route-handlers` |
| M2 | Repository layout | mechanical | `layout`, codemods `import-paths`, `cwd-paths`, `react-types` |
| M3 | `app/**/route.ts` route handlers | mechanical | `layout`, codemod `route-handlers` |
| M4 | `NextResponse.redirect`, `redirect()` | mechanical / guided | codemod `route-handlers`; compat `redirect()` |
| M5 | next-auth (server) | rewrite | templates `auth/*`, codemod `auth-imports` |
| M6 | `next-auth/react` | mechanical | codemod `auth-imports`, template `auth/client` |
| M7 | Middleware with a matcher | guided | `generate session-gate` |
| M8 | Server actions (`"use server"`) | mechanical | codemod `server-actions` |
| M9 | Root layout, metadata, Open Graph files | guided | `layout` (files to `public/`), [layouts.md](layouts.md) |
| M10 | Route group layouts | guided | [layouts.md](layouts.md) |
| M11 | Pages | mechanical | codemod `pages` |
| M12 | `next/navigation` | mechanical | codemod `next-imports`, template `compat/navigation` |
| M13 | `next/link`, `next/image`, `next/form` | mechanical | codemod `next-imports` |
| M14 | `process.env` in client modules, base path | mechanical | codemod `client-env` |
| M15 | Vercel and Next.js services | guided | [services.md](services.md); codemods `next-imports`, `server-only`, `prune-deps` |
| M16 | `fetch(..., { next: { revalidate } })` | mechanical | codemod `fetch-cache` |
| M17 | Build-time database migrations | guided | `generate migrations` |
| M18 | Shell streamed behind Suspense | guided | [layouts.md](layouts.md) |
| M19 | Package manager and lockfile | mechanical | `freeze-deps` |
| M20 | Lint and TypeScript config | mechanical | `layout`, [tooling.md](tooling.md) |
| X1 | `error.tsx`, `not-found.tsx` | mechanical | codemod `pages` |
| X2 | Async pages, pages reading `params`/`searchParams` | guided (mechanical when only the props are awaited) | codemod `pages`, [pages.md](pages.md) |
| X3 | `next/headers` | guided | [pages.md](pages.md) |
| X4 | Nested layouts outside groups | guided | [layouts.md](layouts.md) |
| X5 | Route segment config (`maxDuration`, `dynamic`...) | mechanical | codemod `route-handlers` |
| X6 | `next/dynamic` | guided | [services.md](services.md) |
| X7 | Tailwind through PostCSS, CSS Modules | mechanical | `layout --drop-next-files`, [tooling.md](tooling.md) |

Not covered (the inventory lists them apart): the Pages Router, parallel
and intercepting routes, `loading.tsx`, `template.tsx`, `default.tsx`,
`next/cache`, `next/og`, generated `sitemap`/`robots`/`manifest`,
`next.config` `rewrites`/`redirects`/`headers`/`i18n`, Next.js-bound i18n
libraries, auth libraries other than next-auth, inline `"use server"`
functions, PostCSS plugins other than Tailwind, Sass, monorepo packages
besides the app.

## M1: stream responses

- Rule: the handler keeps returning its Fetch `Response`;
  `fetchHandler` turns it into an `HttpResponse` with the body stream,
  status and headers (F2).
- Trap: returning a Fetch `Response` from a bare `endpoint().handle()` is no
  type error and answers `200 {}`. Never return one without `toHttpResponse`.
- Putnami's own `Stream()` is SSE with `Accept: text/event-stream`; it is not
  the AI SDK protocol. Keep the raw stream.

## M2: layout

- Rule: route handlers and the files of their folders go to
  `<project>/src/api/` (URL path without route groups; without the leading
  `/api` when every handler was under it, mounted with
  `api({ prefix: "/api" })`; else the full path, `api()` without prefix).
  The rest of `app/` goes to `src/app/` with its groups. Every top-level
  folder or root file the app imports goes to `src/`; tests and scripts stay
  at the root. `public/`, `components.json`, `drizzle.config.*`,
  `prisma/` go to the project folder. Aliases are re-rooted on `src/`.
- Traps: the server and the project's tools run from the project folder:
  cwd-relative paths (`"./lib/db/migrations"`, `".env.local"`) change
  (codemod `cwd-paths`). Bun's isolated linker installs the project's
  packages under `<project>/node_modules`: a CSS `@source` into
  `node_modules` changes too. A Next.js app on React 19 may type-check with
  React 18 types (Next.js ships 19's): the project gets `@types/react` 19,
  `useRef<T>()` needs an argument (codemod `react-types`) and some
  `RefObject` props need a cast (tsc lists them).
- The strict flags of the workspace tsconfig (F3) are relaxed in the
  project's tsconfig; keep them relaxed until the code is migrated.

## M3: route handlers

- Rule: `export async function GET(request, context) {...}` →
  `export const GET = fetchHandler(async (request: Request, context) => {...});`.
  `NextRequest` → `Request`, `request.nextUrl` → `new URL(request.url)`,
  `NextResponse.json` → `Response.json`, `new NextResponse` → `new Response`.
  `context.params` is a promise of the route params, as in Next.js 15.
- Traps: the default body limit is 1 MiB: an upload route needs
  `fetchHandler(handler, { maxBodySize })` above its own limit, or it
  answers 413 before its own validation. `request.cookies` of `NextRequest`
  has no equivalent: parse the `cookie` header or use the session. A
  handler re-exported from another module, or built by a factory, is not
  wrapped: wrap it by hand. API routes are exempt from CSRF.
- `[...param]` catch-all folders are not documented for `api()`: test one,
  or register the route by hand.

## M4: redirects

- Rule: `NextResponse.redirect(new URL(path, request.url))` →
  `new Response(null, { headers: { location: path }, status: 307 })`, a
  relative `Location`. Other targets → `Response.redirect(url, 307)`.
  `redirect()` of `next/navigation` in server code throws a 3xx `Response`
  (compat module): in a loader that works on a full load and on a client
  navigation (or use `redirect()` of `@putnami/application` there, as
  `data-loading.md` shows); in a component it does not: move the check to
  the page's loader.
- Trap: tests must compare the path and query of `Location`, not the URL.

## M5, M6: next-auth

See [auth.md](auth.md).

## M7: middleware

See [middleware.md](middleware.md).

## M8: server actions

- Rule: per `"use server"` module: its code moves to
  `src/server/<name>-actions.ts` without the directive; each exported
  function gets `src/api/actions/<kebab-name>/post.ts`
  (`serverActionEndpoint(fn)`); the old path becomes a client stub with the
  same names and types (`Parameters<typeof server.fn>`, type-only import),
  so client call sites do not change. Server importers import the server
  module.
- Protocol: arguments as a JSON array; when the last argument is a
  `FormData` (`useActionState`, `<form action>`), the form is the body and
  the other arguments go in `x-action-args`. A thrown error answers 500
  `{ error }` and the stub rejects, as the action's promise did.
- Traps: arguments and results must be JSON (no `Date` revival, no
  `Map`): check the action signatures. `redirect()` inside an action does
  not navigate: return a value and navigate in the client. Putnami's own
  `action()` is a form POST to a page; it fits `<form action>`, not an
  imported function called from an event handler.

## M9, M10, M18, X4: layouts

See [layouts.md](layouts.md).

## M11, X1: pages, error and not-found

- Rule: `export default function Page() {...}` →
  `export default page().render(function Page() {...});`; `error.tsx` →
  `error().render(...)`, `not-found.tsx` → `notFound().render(...)`.
- A page async only to await `params`/`searchParams` reads them with
  `useParams()`/`useSearchParams()` instead. The codemod leaves other async
  pages, other props and error pages reading `{ error, reset }`: see
  [pages.md](pages.md).

## M12: next/navigation

- Rule: the import moves to `lib/compat/navigation` (`useRouter`,
  `usePathname`, `useSearchParams`, `useParams`, `redirect`, `notFound`).
- Traps: Next.js syncs `usePathname()` with `history.pushState` calls the
  app makes itself; the router of `@putnami/web` does not: the compat module
  patches `pushState`/`replaceState`. `router.refresh()` re-ran server
  components and the middleware: the compat module reloads the page.
  `router.push` scroll options are ignored.

## M13: next/link, next/image, next/form

- Rule: `Link` with `href` maps to `to` of `@putnami/web`'s `Link`;
  `next/image` renders a plain `<img>` (no optimizer: `fill` becomes an
  absolutely positioned image); `<Form action>` becomes `<form action>`.
- Trap: `next/image` checked `remotePatterns`; a plain `<img>` loads any
  source: the page CSP decides (F12).

## M14: client process.env, base path

- Rule: in every module the client imports (the inventory lists them),
  `process.env.X` → `env.X` of `lib/env`. A base path
  (`NEXT_PUBLIC_BASE_PATH` or the like) is dropped with
  `--drop-base-path NAME` unless the app must keep serving under a prefix.
- Traps: Next.js inlined `NEXT_PUBLIC_*`, the `env` of `next.config` and
  `NODE_ENV` in the client bundle; the Putnami client has no `process`
  (F11): `env.X` is undefined in the browser. For a value the browser
  needs, publish it: the root layout's loader returns it and the layout sets
  `window.__PUBLIC_ENV__` before the app reads it, or pass it as a prop. A
  server-only variable read on the client was undefined under Next.js too.

## M15: services

See [services.md](services.md).

## M16: fetch cache

- Rule: `fetch(url, { next: { revalidate: N } })` →
  `fetchWithRevalidate(url, N)`, an in-memory cache of successful GET
  answers. Other options pass through.
- Traps: `next.tags` and `revalidateTag` have no equivalent;
  `cache: "force-cache"` is reported, not rewritten.

## M17: build-time migrations

- Rule: what the build script ran before `next build` runs in the
  `migrate()` hook of a plugin, before the server listens
  (`generate migrations` for Drizzle; for Prisma, run
  `prisma migrate deploy` there).
- Trap: the migrations folder is read from the working directory, the
  project folder under `putnami serve` and for the executable.

## M19: package manager

See [tooling.md](tooling.md).

## M20, X7: lint, TypeScript, styling

See [tooling.md](tooling.md).

## X2, X3: server data in pages

See [pages.md](pages.md).

## X5: route segment config

- Rule: `maxDuration`, `dynamic`, `runtime`, `revalidate`, `fetchCache`,
  `preferredRegion` are dropped: a long-running Bun server has no function
  timeout, no edge runtime and no ISR. Check what `revalidate` cached and
  cache it explicitly when it mattered.

## X6: next/dynamic

See [services.md](services.md).
