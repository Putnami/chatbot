# Layouts (M9, M10, M18, X4)

Putnami renders `<html>`, `<head>` and `<body>`: a layout renders what goes
inside, with `layout().render()` and `<Outlet />` where Next.js put
`children`.

## Root layout (M9)

- `<html lang>` → `<Lang>en</Lang>`; `metadata.title` → `<Title>`;
  `metadata.description` and the others → `<Meta name=... content=...>`;
  `viewport` → `<Meta name="viewport" ...>`.
- `className` on `<html>` or `<body>`: put it on a wrapper `<div>`, or set it
  on `document.documentElement` in an effect when a library reads it there
  (themes).
- An inline `<script>` in `<head>` (theme bootstrapping): a component that
  runs it in `useEffect`, or keep it and allow it in the CSP (F12).
- Open Graph and icon files beside a page (`opengraph-image.png`,
  `twitter-image.png`, `icon.png`, `favicon.ico`) are a Next.js file
  convention: `layout` moves them to `public/`; add the `og:image` and
  `twitter:image` metas (absolute URLs when crawlers need them).
- Server reads of the root layout (`cookies()`, `auth()`) move to
  `src/app/layout.loader.ts`; the layout reads `useLoaderData()`.
- Providers stay in the root layout. A session provider gets its initial
  session from the loader ([auth.md](auth.md)).

## Route group layouts (M10)

A layout in `app/(group)/layout.tsx` wraps only the group's pages.

- Today (F7): layouts of several groups under the same URL prefix overwrite
  each other: the last one wins for every page, and the root layout is lost.
  Workaround: turn each group layout into a plain component
  (`components/shells/<group>-layout.tsx`, taking `children`), and let the
  root layout pick the shell from the path name (`useLocation()`). Their
  server reads move to the root layout's loader.
- When F7 is fixed: each group layout maps one to one to
  `layout().render()` with its own `layout.loader.ts`. Remove the shells.
- A single group with a layout, or groups under distinct prefixes, can be
  tried as is: check that `/` and one page of each group render their own
  layout and the root providers.

## Nested layouts (X4)

`app/dashboard/layout.tsx` → `layout().render(function DashboardLayout() {
... <Outlet /> ... })`. Parallel route slots (`@modal`) passed as props have
no equivalent: render the slot's content from the layout itself.

## Streamed shells (M18)

A Next.js layout can stream a static shell first (a `<Suspense>` fallback,
`cacheComponents`) and the interactive part after; Next.js hydrates before
the `load` event. Putnami's router imports the page module after the
bootstrap script, and hydration can end after `load` (F15): a test (or a
user) clicking right after `load` hits server HTML without handlers.

- Apply only when the oracle shows lost clicks or ignored inputs right after
  a page load.
- Workaround: the server renders the shell's fallback; the client mounts the
  interactive shell once hydrated (`useEffect` sets a flag); pages that must
  render on the server stay rendered but hidden until hydrated; a short
  settle delay (about 200 ms) before taking pointer events covers autofocus
  effects that close popovers. Mark it with F15 and remove it when Putnami
  preloads the page chunk.
