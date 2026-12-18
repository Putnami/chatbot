# Middleware to an http() middleware (M7)

`middleware.ts` (or `proxy.ts` since Next.js 16) runs before matching routes.
Putnami's `http().use(middleware)` runs before every route; the matcher
becomes a path test.

## Steps

1. `kit generate session-gate <repo>` writes `server/session-gate.ts`: the
   matcher as regular expressions (`matches(pathname)`), a `redirect()`
   helper, `auth()` already read, and the body of the old middleware as a
   comment. It registers the gate in `main.ts` (`http().use(sessionGate)`).
2. Port the body:
   - `request.nextUrl.pathname` → `pathname`;
   - `NextResponse.next()` → `return next()`;
   - `NextResponse.redirect(new URL(p, request.url))` → `return redirect(p)`
     (relative `Location`; compare paths in tests);
   - `new Response(body, init)` → `new HttpResponse(body, init)`;
   - `getToken()` / `auth()` → the session read at the top;
   - `request.cookies.get(name)` → parse `ctx.req.headers.get("cookie")`;
   - `NextResponse.rewrite(url)` → no equivalent: call the target handler or
     redirect.
3. Order: the early exits of the old middleware (health checks, auth routes)
   stay first; then the matcher; then the session checks.
4. Delete `middleware.ts` / `proxy.ts`.

## Traps

- The Next.js matcher also matched public files (only a negative lookahead
  kept `_next/static` and the like out). Putnami serves its assets and its
  storage routes before the app's middleware; a negative lookahead for
  `_next/*` can stay, it no longer matters.
- The gate must not cover the routes that create a session (sign-in, guest
  sign-in), or every request redirects to itself.
- `next()` returns the response: a middleware can change headers on the way
  out (the page CSP of F12 is replaced there).
- Exempt public files the app serves itself (attachments, uploads) when
  they were public before.
