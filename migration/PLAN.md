# Plan: cut the cost of a Next.js to Putnami migration

Inputs: phase A of this repository (the chatbot migrated by hand with an
agent, `MAPPING.md` M1–M20, `FRICTIONS.md` F1–F17, `REPORT.md`), the three
RealWorld builds of putnami/realworld, and the kit of phase B (in progress
when this was written).

## Where the cost of phase A went

Phase A: about 2 h and $32 for an app of 175 files; 71/71 characterization
tests green at the end.

| Share | What | Removable by |
|---|---|---|
| ~35% | Writing the characterization oracle on the Next.js app | An oracle generator, then reuse |
| ~25% | Frictions: re-resolved transitive versions (F9, F13, ~30 min alone), group layouts (F7), hydration race (F15), `Response` passthrough (F2), lint config (F16) | Framework and CLI fixes |
| ~20% | Mechanical edits: routes, pages, imports, `process.env`, `fetch` revalidate | Codemods and a compat package |
| ~15% | Rewrites that follow one shape: auth, server actions, middleware | Templates |
| ~5% | Judgment: Vercel services, build-time migrations, what not to migrate | Inventory and the skill |

Of the 20 mapping entries, 11 are mechanical, 7 guided and 1 a rewrite.
Four of the guided entries exist only because of a framework gap (M1, M10,
M18, M19).

## Target

The same app, replayed from the oracle commit `73550dd` (phase C):
**under $10 and 40 minutes**, oracle green, no hand-written shim. Then
umami, a larger App Router app, under the same tooling, with a cost per
route that does not grow with the app.

## Levers, in order of return

### 1. Framework and CLI fixes (removes the frictions)

Opened on putnami/putnami, first wave in progress:

| Mapping or friction | Issue |
|---|---|
| M1, F2: endpoint returning a `Response` | putnami/putnami#2452 |
| M10, F7: route group layouts | putnami/putnami#2456 |
| M18, F15: hydration preload | putnami/putnami#2457 |
| M19, F9, F13: foreign lockfile | putnami/putnami#2448 |
| F6, init in an existing repository | putnami/putnami#2447 |
| M20, F16: existing lint config | putnami/putnami#2449 |
| F8: types step and tsconfig | putnami/putnami#2451 |
| M14, F10, F11: client `NODE_ENV`, session secret | putnami/putnami#2466 |
| F12: CSP for pages | putnami/putnami#2458 |
| F1: "Coming from Next.js" guide | putnami/putnami#2467 |

Each fix turns a guided entry into a mechanical one or deletes it.

### 2. `@putnami/next-compat`: one package instead of shims per app

Phase A wrote the same compat modules any App Router app needs. Shipping
them as a package makes the import swap the whole migration for those call
sites:

- `next/navigation`: `useRouter`, `usePathname`, `useSearchParams`,
  `redirect`, `notFound` on the router of `@putnami/web`;
- `next/link`, `next/form`, `next/image` (plain `img` with the same props,
  optimization opt-in later), `next/font` (CSS variables);
- `next/headers`: `cookies()`, `headers()` on the request context;
- `next/server`: `NextResponse` helpers mapped to `HttpResponse`;
- `route.ts` handlers: `fetchHandler` mounting named `GET`/`POST` exports;
- `fetch(url, { next: { revalidate } })`.

The package is a bridge: each export carries a deprecation pointing to the
native API, and a later codemod replaces it.

### 3. `putnami migrate next`: a command, not a session

One CLI entry with sub-steps, each idempotent and runnable alone:

1. `inventory`: reads the app and writes `migration/inventory.json` and a
   Markdown plan: route handlers by method, pages and layouts (route groups,
   parallel and intercepting routes), server actions and their call sites,
   middleware matchers, async server components that fetch data, `revalidate*`
   and Cache Components use, `generateStaticParams`, metadata exports,
   client `process.env` reads, `next-auth`/Clerk/other auth, Vercel packages.
   Each item is classified mechanical, guided or rewrite, with the blockers
   that stop a migration (for example a feature Putnami lacks).
2. `freeze`: pins the resolved versions of the existing lockfile (through
   putnami/putnami#2448) before any other change.
3. `adopt`: `putnami init` in place, one project, the app's tsconfig and lint
   config kept.
4. `codemod`: AST transforms (ts-morph), each with unit tests on fixtures:
   routes, pages to `page().render`, layouts to `layout().render`, metadata
   to `<Title>`/`<Meta>`, `next/*` imports to the compat package, server
   actions to one endpoint plus one client stub with the same signature.
5. `generate`: templates for the rewrites that follow one shape: cookie
   sessions from `next-auth` credentials and JWT setups, the session gate
   from the middleware matcher, action endpoints.
6. `verify`: runs the oracle against the Putnami app and writes the report.

The agent's job shrinks to the guided items the inventory lists, one at a
time.

### 4. Oracle first, generated

The oracle caught every behavior break of phase A that build and types let
through (uploads, a stream frozen at its first word, hydration races). It
was also the largest single cost. `putnami migrate next oracle` generates a
first characterization suite from the inventory, before any change:

- one smoke test per page route (status, title, no console error);
- one contract test per route handler, recorded from the running Next.js
  app (status, headers that matter, body shape), replayed against Putnami;
- auth flows from the detected auth library (register, login, guarded
  redirect).

The agent then adds the app-specific journeys only.

### 5. The `migrate-from-next` skill

Phase B writes its first version. It sequences the command above and owns
the judgment: run the oracle green on Next.js, freeze, adopt, codemod,
generate, then each guided item with a `MAPPING.md` entry, never edit the
oracle to pass, report what was not migrated and why. It ships as agent
content of the CLI, like `build`.

### 6. Incremental mode for large apps

For an app the size of umami, a big-bang migration keeps the oracle red
for hours. A strangler mode lets Putnami serve the migrated routes and
proxy the others to the running Next.js app, so the oracle stays green
route by route and the migration can stop and resume. This is a `http()`
proxy middleware plus an inventory flag per route.

### 7. Measure it

A `migrate-next` task in the DX bench (`typescript/bench/dx`) with a corpus
of App Router apps of rising size (the chatbot at `73550dd`, two small
public apps, then umami), five runs per app, recording cost, turns, time,
oracle result and hand-written lines. A lever ships when it moves those
numbers, not before.

## Order of work

1. Wave 1 of the framework fixes (in progress), and phase B's kit.
2. Phase C: replay the chatbot with the kit only. Compare with phase A's
   $32: this measures the kit before any investment in the CLI.
3. Move what phase C proves into the CLI (`migrate next`) and the compat
   package; the kit's Python and scripts are prototypes.
4. Oracle generator, then umami in strangler mode.
5. Bench task and corpus, then the docs guide written from the final
   mapping.

## Risk

The chatbot and umami render mostly on the client. An app built on async
server components that fetch their data, `revalidatePath` after server
actions, and Cache Components has no mechanical mapping: each such
component becomes a loader plus a client component. The inventory must
count them, and the plan must give a cost per such component before a
migration starts.
