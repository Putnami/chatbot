# Frictions, phase A (canary rerun)

Run on the `putnami` CLI 0.7.2 canary (`0.7.2-20261218123356-e1086d477`).
Start: 2026-12-18 13:57 UTC. Each entry is written when it happens.

## F1: no "Coming from Next.js" guide in the installed docs or on putnami.dev
- When: 2026-12-18 14:03 UTC (turn ~8)
- Category: doc
- What happened: `grep -ril "next.js"` over `node_modules/@putnami/*` finds
  nothing, and `https://putnami.dev/llms.txt` lists no page about Next.js or
  about migrating an app from another framework. `@putnami/web`'s
  `doc/migration-guide.md` is about Putnami's own React v1 to v2.
- Cost: ~1 turn, 3 min (searching), then the concepts are mapped by reading
  `AI.md` of `@putnami/web` and `@putnami/application` (about 26 KB).
- Workaround: map the constructs one by one from the two `AI.md` files.
- Suggested fix: a "Coming from Next.js" page: `app/**/route.ts` →
  `src/api/**/route.ts`, `page.tsx`/`layout.tsx` → `page()`/`layout()`,
  server actions → `action()` or endpoints, middleware → `.use()`/plugin,
  `next/navigation` → `useNavigate`/`useParams`, `next/link` → `Link to`.

## F2: `putnami init` in a pnpm repository creates a project pnpm does not install
- When: 2026-12-18 14:40 UTC (turn ~75)
- Category: tooling
- What happened: `putnami init` without flags refused, rightly ("holds the
  markers of typescript at the root: without a terminal init cannot ask which
  to declare"). `putnami init --extension typescript --project chatbot
  --project-path apps/chatbot --channel canary` then kept pnpm (good: the
  lockfile is only touched, not re-resolved, `@types/bun` is added to the root)
  and wrote `apps/chatbot/package.json` with `"@putnami/web": "catalog:"`.
  But it wrote no `packages:` entry and no `catalog:` in
  `pnpm-workspace.yaml`, so `putnami install` printed "Workspace setup
  completed" and installed nothing: `apps/chatbot/node_modules/@putnami` did
  not exist. Tried first in a scratch copy of the repository.
- Cost: ~3 turns, 5 min.
- Workaround: add `packages: [apps/*]` and a `catalog:` with the four
  `@putnami/*` versions to `pnpm-workspace.yaml`; `putnami install` then ran
  pnpm and installed them.
- Suggested fix: when the workspace's package manager is pnpm, have init
  write the project path into `pnpm-workspace.yaml` `packages` and the
  catalog entries into its `catalog`, or fail `putnami install` when a
  project's `catalog:` dependency has no catalog entry.

## F3: the Tailwind setup the docs give fails `putnami install` under pnpm
- When: 2026-12-18 14:47 UTC (turn ~85)
- Category: tooling
- What happened: `doc/styling.md` of `@putnami/web` says to install
  `tailwindcss` and `bun-plugin-tailwind`. `bun-plugin-tailwind` depends on
  the `bun` npm package, whose install script pnpm 12 blocks:
  `putnami install` failed with `ERR_PNPM_IGNORED_BUILDS ... Ignored build
  scripts: bun@1.4.5` and `putnami: deps install: deps install failed`.
- Cost: 1 turn, 2 min.
- Workaround: `allowBuilds: { bun: false }` in `pnpm-workspace.yaml` (the
  toolchain's own Bun is used, the npm `bun` binary is not needed).
- Suggested fix: under pnpm, have `putnami deps add bun-plugin-tailwind`
  (or init) record `bun: false` in `allowBuilds`, or say it in the styling
  page.

## F4: the base tsconfig an application gets emits declarations, and moved code trips three stricter flags
- When: 2026-12-18 15:05 UTC (turn ~110)
- Category: convention
- What happened: `putnami build --projects chatbot` failed `build~types` on
  code that type-checked under Next.js: `noImplicitReturns` (6 places),
  `noPropertyAccessFromIndexSignature` (the mock models, `process.env.X`),
  `allowJs` off (`lib/editor/diff.js`), and, once those were relaxed, 15
  errors TS2742 "The inferred type of 'createDocument' cannot be named without
  a reference to 'Context' from '.pnpm/@ai-sdk+provider-utils...'. This is
  likely not portable", which come from `"declaration": true` in the
  workspace's base `tsconfig.json`. An application project publishes no
  types. The project's `AGENTS.md` does warn about the three extra flags.
- Cost: 3 turns, 6 min.
- Workaround: in `apps/chatbot/tsconfig.json`: `noImplicitReturns: false`,
  `noPropertyAccessFromIndexSignature: false`, `allowJs: true`,
  `declaration: false`.
- Suggested fix: no `declaration` for `type: application` projects; an
  "adopt existing code" mode (or a migration note) that starts from the
  source project's compiler flags.

## F5: React 19 types under the template break `useRef` code written for `@types/react` 18
- When: 2026-12-18 15:00 UTC (turn ~108)
- Category: convention
- What happened: the template pins `@types/react` ^19 (the app had ^18). Three
  call sites failed: `useRef<T>()` without an argument ("Expected 1
  arguments"), `RefObject<HTMLDivElement | null>` not assignable to
  `RefObject<HTMLDivElement>` (two places). Keeping `@types/react` 18 is not an
  option: the template's own code then fails ("Type 'bigint' is not
  assignable to type 'ReactNode'"), seen in the scratch copy.
- Cost: 1 turn, 3 min.
- Workaround: edit the three call sites.
- Suggested fix: none in the framework; a migration guide should list it.
