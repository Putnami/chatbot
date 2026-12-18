# next-auth to Putnami cookie sessions (M5, M6)

next-auth with a JWT session keeps the user in an encrypted cookie. Putnami's
cookie sessions do the same (`useSession`, `setSession`, `deleteSession` of
`@putnami/application`, configured by `session.*` in `conf/.env.yaml`).

## What the kit writes

`codemods auth-imports` (when it finds `NextAuth(...)`):

- `lib/auth/types.ts`: `Session`, `User`, `SessionUser` with next-auth's
  fields. Add the fields the app's `jwt()` and `session()` callbacks put on
  the token (an id, a role, a user type) and the app's own types that lived
  in the auth module.
- `lib/auth/server.ts`: `auth()` (same async signature, so call sites do not
  change), `signInAs(user)`, `signOut()`, and `authorizeCredentials()` to
  fill with the body of each credentials provider's `authorize()`.
- `lib/auth/client.tsx`: `SessionProvider`, `useSession()` (`{ data, status,
  update }`), `signOut({ redirectTo })`.
- `api/auth/session/get.ts` and `api/auth/signout/post.ts`.
- `server/session-secret.ts`, imported first by `main.ts`: derives the
  64-hex-character key Putnami needs from `AUTH_SECRET` (F10).
- `conf/.env.yaml`: the `session` block.
- Every importer of the module that called `NextAuth(...)` imports
  `lib/auth/server` (types: `lib/auth/types`); `next-auth/react` →
  `lib/auth/client`.

## What you port

1. **Credentials providers**: `authorize()` → `authorizeCredentials()`; keep
   the timing-safe dummy comparison when the user does not exist.
2. **Sign-in flows**: `signIn("credentials", formData)` in an action →
   `const user = await authorizeCredentials(...); if (user) signInAs(user);`.
   A provider that creates a user (guest, anonymous) → a function that
   creates it and calls `signInAs`, used by the route that started it.
   `signIn(..., { redirectTo })` → return the status and navigate in the
   client, or answer a 307 from a route handler.
3. **OAuth providers**: not covered by the templates. Putnami has OAuth
   support (`oauth.md` of `@putnami/application`); port the provider
   configuration there and keep `signInAs` for the session.
4. **The session in the root layout**: `layout.loader.ts` returns
   `await auth()`; the layout renders
   `<SessionProvider session={data.session}>`. next-auth's provider fetched
   the session after hydration (`status: "loading"` first); the loader gives
   it at the first render.
5. **The `[...nextauth]` route**: delete it with the auth module and
   `auth.config.ts` once nothing imports them.
6. **`getToken()` of `next-auth/jwt`** in a middleware: `await auth()`.

## Traps

- Cookie names change (`authjs.session-token` → `session`): tests must not
  depend on them; existing sessions are lost at the switch.
- `AUTH_SECRET` is often base64: the key derivation handles it (F10).
- A guest or anonymous user created on the first request: the session gate
  redirects to the route that creates it; keep that route outside the gate.
