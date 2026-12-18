# Server data in pages (X2, X3)

A Next.js page can be an async server component that reads the database,
`params`, `searchParams`, `cookies()` or `headers()` while it renders. A
Putnami page renders the same on the server and the client; its server reads
go to a loader beside it.

## Decision rules

1. **The page only reads `params` or `searchParams`** to pick what to show:
   drop the props, read them with `useParams()` / `useSearchParams()` of the
   compat navigation module (or of `@putnami/web`). Wrap with
   `page().render()`. The codemod `pages` does it when the page's only
   awaits are `await params` / `await searchParams`.
2. **The page awaits data** (database, fetch, the session): move the reads
   to `loader.ts` in the same folder:

   ```ts
   // src/app/(group)/things/[id]/loader.ts
   import { loader } from "@putnami/web";
   export default loader(async (ctx) => {
     const thing = await getThing(ctx.params.id);
     if (!thing) throw new Response("Not found", { status: 404 });
     return { thing };
   });
   ```

   and read them in the page with `useLoaderData<{ thing: Thing }>()`. The
   page stops being async. A thrown 404 renders the nearest `not-found.tsx`;
   a thrown redirect (`redirect()` of `@putnami/application`) redirects on a
   full load and a client navigation alike.
3. **The page reads `cookies()` or `headers()`**: the loader reads
   `ctx.req.headers` (cookie header included); a session read is `auth()`
   ([auth.md](auth.md)), which works in loaders, endpoints and middleware.
4. **The page exports `metadata` or `generateMetadata`**: render
   `<Title>` and `<Meta>` of `@putnami/web` in the page, from loader data for
   the dynamic case.
5. **The page renders nothing of its own** (the layout renders the content
   from the URL, as chat-like shells do): keep the route with a page that
   renders `null`, so the URL exists.
6. **`generateStaticParams`**: pre-rendering of `@putnami/web`
   (`rendering-modes.md`, `paths()`); without it, the route renders on
   request.

## error.tsx

`error()` pages get no props: read the error with `useRouteError()` of
`@putnami/web`; `reset()` becomes a navigation or a reload.

## Traps

- A loader's data is serialized to the client: no `Date` objects without
  revival, no class instances.
- `searchParams` in Next.js 15 is a promise; in a loader it is
  `new URL(ctx.req.url).searchParams`.
