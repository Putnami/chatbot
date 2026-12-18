# Templates

The modules a migration writes once per app. The codemods and generators
write them into the project when they first need them; the `@/lib/...` and
`@/server/...` imports are rewritten to the project's alias. `{{name}}`
placeholders are filled by the command that writes the file.

Checked against `@putnami/application` 0.7.1, `@putnami/web` 0.7.1,
`@putnami/storage` 0.7.1 and Bun 1.4.5: `bun scripts/check-templates.ts
<project>` renders every template as the codemods write it, plus a route
handler, a server action endpoint and a client stub, and type-checks them
with the workspace tsconfig against the packages installed in `<project>`.
Re-run it on a newer Putnami before a migration.

| Template | Written to (under `src/`) | Written by | Entry | Workaround it carries |
|---|---|---|---|---|
| `http/fetch-handler.ts` | `lib/http/fetch-handler.ts` | codemods `route-handlers`, `server-actions` | M1, M3 | F2 |
| `http/request.ts` | `lib/http/request.ts` | codemod `next-imports` (`@vercel/functions`) | M15 | - |
| `lib/env.ts` | `lib/env.ts` | codemod `client-env` | M14 | F11 |
| `lib/cached-fetch.ts` | `lib/cached-fetch.ts` | codemod `fetch-cache` | M16 | - |
| `compat/navigation.ts` | `lib/compat/navigation.ts` | codemod `next-imports` | M12 | - |
| `compat/link.tsx` | `lib/compat/link.tsx` | codemod `next-imports` | M13 | - |
| `compat/image.tsx` | `lib/compat/image.tsx` | codemod `next-imports` | M13 | - |
| `auth/types.ts` | `lib/auth/types.ts` | codemod `auth-imports` | M5 | - |
| `auth/server.ts` | `lib/auth/server.ts` | codemod `auth-imports` | M5 | - |
| `auth/client.tsx` | `lib/auth/client.tsx` | codemod `auth-imports` | M6 | - |
| `auth/session-endpoint.ts` | `api/auth/session/get.ts` | codemod `auth-imports` | M6 | - |
| `auth/signout-endpoint.ts` | `api/auth/signout/post.ts` | codemod `auth-imports` | M6 | - |
| `auth/session-secret.ts` | `server/session-secret.ts` | codemod `auth-imports` | M5 | F10 |
| `auth/env.yaml` | `<project>/conf/.env.yaml` | codemod `auth-imports` | M5 | - |
| `actions/call.ts` | `lib/actions/call.ts` | codemod `server-actions` | M8 | - |
| `actions/server-action.ts` | `lib/actions/server-action.ts` | codemod `server-actions` | M8 | - |
| `server/session-gate.ts` | `server/session-gate.ts` | `generate session-gate` | M7 | - |
| `server/migrations.ts` | `server/migrations.ts` | `generate migrations` | M17 | - |
| `workspace/*` | the project and workspace files | `layout` | M2 | F3 |

The templates are generic: they keep the API of the Next.js module they
replace (`useRouter`, `Link` with `href`, `auth()`, `useSession()`), so call
sites change their import path only. What is specific to an app (its
credentials check, its middleware's logic, the fields of its session) is left
as a marked place to fill, never guessed.
