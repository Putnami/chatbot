# Report, phase B: a Next.js to Putnami kit extracted from phase A

The kit is in `migration/kit/`: an inventory, a dependency freeze, a layout
command, twelve codemods, two generators, the templates they write, and the
`migrate-from-next` skill with its references. It runs with Bun from its own
folder against a path given on the command line, with two dependencies of
its own (`typescript`, `diff`). Nothing in its code or skill names the
chatbot: the chatbot appears in `examples/` only, and the tests run on
fixtures of the kit's own (`test/fixtures/`).

## Results

| Check | Result |
|---|---|
| Unit tests (`bun test test/`: inventory, freeze, layout, codemods, generators) | 42 passed, 0 failed |
| Kit type check (`tsc --noEmit -p .`) | clean |
| Templates against `@putnami/*` 0.7.1 (`scripts/check-templates.ts`) | 23 files type-check |
| Inventory of the oracle commit `73550dd` | `examples/chatbot-plan.md`: 63 constructs, 2 not covered |
| Reproduction of phase A on `73550dd` | 54.4% of phase A's changed lines (50.7% before the formatter); 163 of 213 files identical or close |
| `tsc` on the kit's result, before any guided step | 35 errors, every one in a guided or rewrite entry |
| Inventory of `putnami/umami` (`master`, `71b7be5`) | `examples/umami-plan.md`: 47 constructs, 20 not covered |
| Full kit run on a copy of umami | layout of 1,999 files, 216 handlers wrapped, 60 page files wrapped; a second run changes nothing |

## Coverage of MAPPING.md

| Entry | Inventory | Codemod | Template | Skill | What stays manual |
|---|---|---|---|---|---|
| M1 stream route handler | yes | `route-handlers` | `fetch-handler` | mapping | - |
| M2 layout | yes | `layout`, `import-paths`, `cwd-paths`, `react-types` | `workspace/*` | mapping, tooling | `RefObject` casts tsc lists |
| M3 route handlers | yes | `route-handlers` | `fetch-handler` | mapping | re-exported or factory-built handlers, `maxBodySize` of uploads |
| M4 redirects | yes | `route-handlers` | compat `redirect()` | mapping | `redirect()` in server components → loaders |
| M5 next-auth | yes | `auth-imports` (call sites) | `auth/*` | auth | `authorize()`, sign-in flows, the app's session fields |
| M6 next-auth/react | yes | `auth-imports` | `auth/client` | auth | the provider in the root layout |
| M7 middleware | yes | - | `generate session-gate` (matcher) | middleware | the middleware's body |
| M8 server actions | yes | `server-actions` | `actions/*` | mapping | non-JSON arguments, `redirect()` in actions |
| M9 root layout, metadata | yes | `layout` (Open Graph files to `public/`) | - | layouts | the layout itself |
| M10 group layouts | yes | - | - | layouts (F7) | the shells |
| M11 pages | yes | `pages` | - | mapping | - |
| M12 next/navigation | yes | `next-imports` | `compat/navigation` | mapping | - |
| M13 link, image, form | yes | `next-imports` | `compat/link`, `compat/image` | mapping | - |
| M14 client env, base path | yes | `client-env` | `env` | mapping | publishing values the browser needs |
| M15 services | yes | `next-imports` (`@vercel/functions`), `server-only`, `prune-deps` | `http/request` | services | storage, bot protection, telemetry, fonts, scripts, CSP |
| M16 fetch cache | yes | `fetch-cache` | `cached-fetch` | mapping | - |
| M17 build-time migrations | yes | - | `generate migrations` (Drizzle) | mapping | other tools, other build steps |
| M18 hydration shell | hint (`Suspense` in layouts) | - | - | layouts (F15) | all of it, when the oracle shows races |
| M19 package manager | yes | `freeze-deps` | - | tooling | multi-version packages, pruning overrides |
| M20 lint, TypeScript | yes | `layout` (Biome re-rooted, tsconfig) | - | tooling | `putnami lint --no-fix` first |

Entries added for constructs phase A did not meet, from the Putnami docs and
the reading of umami: X1 (`error.tsx`, `not-found.tsx`, codemod), X2 (pages
async only for `await params`: codemod; other server data: guided), X3
(`next/headers`), X4 (nested layouts), X5 (route segment config, codemod in
route files), X6 (`next/dynamic`), X7 (Tailwind through PostCSS, CSS
Modules). They are less proven than the M entries: no migration has run
through them yet.

Not covered, and listed apart by the inventory: the Pages Router, parallel
and intercepting routes, `loading.tsx`, `template.tsx`, `default.tsx`,
`next/cache`, `next/og`, generated metadata routes, `next.config`
`rewrites`/`redirects`/`headers`/`i18n`, Next.js-bound i18n libraries, auth
libraries other than next-auth, inline `"use server"` functions, PostCSS
plugins other than Tailwind, Sass, monorepo packages besides the app.

## Reproduction on this app

`examples/reproduce-chatbot.sh` runs, on a worktree of `73550dd`: the
inventory, `putnami init --extension typescript`, `freeze-deps`,
`layout --project chatbot --drop-next-files`, every codemod with
`--drop-base-path NEXT_PUBLIC_BASE_PATH`, both generators, then Biome with
the layout's config (the skill's next step). `measure` then compares every
file phase A moved, adapted, added or deleted with the kit's file at the same
path. Filters as in phase A's report: no `tests/`, `migration/`, lockfiles,
generated `schema/` and `infra/`, or files `putnami init` writes. The table
of every file is `examples/chatbot-reproduction.md`; the codemods' notes are
`examples/chatbot-codemods.txt`.

| Verdict | Files | Lines phase A changed | Lines the kit reproduces |
|---|---|---|---|
| identical | 133 | 834 | 834 |
| close | 30 | 341 | 236 |
| partial | 18 | 985 | 584 |
| not handled | 32 | 881 | 0 |
| **all** | **213** | **3,041** | **1,654 (54.4%)** |

Before the formatter: 1,542 lines (50.7%). Without the root `package.json`
(650 lines, mostly the generated overrides): 1,210 of 2,391 (50.6%).

By kind of file:

| Files | Count | Lines phase A changed | Reproduced | How |
|---|---|---|---|---|
| Moved unchanged | 90 | 0 | - | 90 identical, at the same paths |
| Moved or adapted sources | 50 | 449 | 285 (63%) | 16 identical, 23 close: import order (Biome's sort did not run as `putnami lint` ran it) or a line of formatting; 11 partial or not handled: guided entries |
| Workspace, manifests, config, deleted files | 32 | 1,496 | 1,232 (82%) | the 522 overrides of phase A are written identical; the kit adds 190 more (packages the tree no longer holds once Next.js is gone, which phase A pruned after the fact) |
| New modules | 38 | 1,004 | 137 (14%) | see below |
| Unit tests of the app | 3 | 92 | 0 | written by phase A after the migration |

How the new modules differ:

- **Templates richer than phase A's modules**: `compat/navigation` (adds
  `useSearchParams`, `useParams`, `redirect`, `notFound`), `compat/link`
  (object `href`), `compat/image` (static imports), `fetch-handler` (route
  `params`), `auth/*` (no app code), `actions/*` (arguments as an array, a
  `FormData` with other arguments), `cached-fetch`, `env`
  (`window.__PUBLIC_ENV__`), `http/request` (`Geo` type). They count as
  partial or not handled although they do what phase A's modules did: the
  measure compares text, not behavior.
- **Guided modules the kit does not write**: the root layout and its loader,
  the group shells, the session gate's logic (the kit writes its matcher),
  the storage module and its route, the CSP, the auth server functions, the
  auth guest route. These are the entries the skill guides.
- **Names**: the server action module of `artifacts/actions.ts` is
  `server/artifacts-actions.ts` (phase A: `artifact-actions.ts`).

`tsc --noEmit` on the kit's result (with phase A's installed packages)
reports 35 errors: imports of `next`, `next-auth`, `botid`, `@vercel/blob`,
`@vercel/otel`, `next/headers`, `next/script` and `next/font` in the
modules the guided steps rewrite or delete; `signIn` and the app's
`UserType` that the auth port provides; three React 19 `RefObject` casts and
one `typeof fetch` cast; a test helper the layout moved with dead code.

## Generality: umami

The inventory ran read-only on `putnami/umami` (`master`, `71b7be5`): 164
route handlers (216 methods), 64 pages, 6 layouts, 21 `next/navigation`
importers, 57 client `process.env` reads, a monorepo (`packages/api-client`,
`packages/mcp`), Prisma, `next-intl`, parallel and intercepting routes. Plan:
`examples/umami-plan.md`. The whole kit then ran on a scratch copy (not
committed): 1,999 files laid out (the 19 files of the handlers outside
`/api` to `src/routes/`), 216 handlers wrapped, 60 pages, error and
not-found files wrapped (39 pages async only to await `params`), 57 client env reads rewritten, and a second run
changed nothing.

What the first inventory missed or misclassified, found by reading the code,
and what changed:

| Finding | Status |
|---|---|
| The middleware is `docker/proxy.ts`, copied into `src/` by the Dockerfile: not found (only `middleware.ts`/`proxy.ts` at the root or `src/` were looked at) | fixed: any module exporting `config.matcher` and a middleware function is reported |
| `export const dynamic` in pages (`login`, `logout`) not listed: only route files were scanned for segment config | fixed |
| `process.env.basePath` on the client counted as a generic inlined variable, not as a base path | fixed (case-insensitive) |
| The build pipeline besides `next build` (Prisma client, rollup tracker and recorder, geo database, OpenAPI client, workspace packages) not listed | fixed: M17 lists every step of the `build` chain |
| Colocated vitest tests not listed | fixed: M20 lists the unit test runner |
| 44 async pages counted as needing a loader (3 min each); 39 only await `params` | fixed: the inventory tells them apart and the `pages` codemod rewrites them with `useParams()` |
| Route handlers outside `/api` (`/p/:slug`, `/q/:slug`, `/compat/...`, `/mcp`, `/.well-known/...`) mirrored the full URL under `src/api/` (`src/api/api/...`) | fixed: they go to `src/routes/`, a second `api()` scan root |
| `next-intl` (15 files, the messages of every page) counts as one gap at a flat 15 minutes | open: a cross-cutting gap is underestimated |
| Custom auth (Bearer tokens, its own JWT) is not detected | open: it carries over as is (the handlers are Fetch code), but the plan says nothing about it |
| 63 `import type { Metadata } from "next"` count 0.5 min each in M9 | open: overestimated; they go with the `metadata` exports |
| The 35 reads of `next.config` `env` values count per occurrence | open: one decision (publish them) covers them all |

The estimates: umami 696 minutes (196 mechanical, 201 guided, 300 for its
20 gaps), the chatbot 241 minutes. Phase A took about 2 hours for the
chatbot, 40 minutes of them for the oracle, which the estimate does not
count: the rates overestimate by about a factor of two, mostly through the
fixed cost of M18 (25 minutes, a hint the inventory cannot confirm) and M19
(30 minutes, which `freeze-deps` now takes).

## Timeline (UTC, 18 December 2026)

| Event | Time |
|---|---|
| Start: brief merged, phase A's record read | 06:38 |
| Inventory on the oracle and on umami, committed | 06:49 |
| `freeze-deps`: phase A's 522 overrides reproduced, committed | 06:51 |
| Layout, codemods, generators, measure: first reproduction 47.8%, then 54.1% | 06:51-07:06 |
| Templates type-checked against 0.7.1; skill and references, committed | 07:09 |
| Umami: kit run end to end, seven inventory fixes, `pages` rule for `await params`, `src/routes/` | 07:09-07:14 |
| Report | 07:15 |

## What phase C should measure

1. **Cost against phase A**: wall time, turns and tokens from the oracle
   commit to the oracle green on the Putnami executable (phase A: about
   1 h 10 after the oracle, 2 h in all), with the kit and the skill only.
2. **Where the time goes**: per step of the skill (freeze, layout, codemods,
   each guided entry), to tell what the kit saved from what it did not touch.
3. **The kit's mistakes**: each codemod change phase C has to revert or fix
   by hand, by codemod: those are bugs of the kit.
4. **The guided entries**: whether the references were enough for auth,
   middleware, layouts (F7, F15) and services, or what phase C had to learn
   from the Putnami docs again (bytes read, as in phase A's "Learning").
5. **Frictions met again**: which of F2 to F17 phase C still hits, and
   whether each workaround the skill prescribes worked as written.
6. **The reproduction share of phase C's own diff**: `measure` with phase
   C's result as the reference, to see how much of the final diff the
   commands wrote.
7. **The estimate**: the inventory's 241 minutes against phase C's real cost,
   to recalibrate the rates before the larger app.
