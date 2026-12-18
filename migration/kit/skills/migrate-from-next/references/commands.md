# Kit commands

Run from anywhere: `bun <kit>/bin/kit.ts <command> <repo> [options]`.
`<repo>` is the repository to migrate. Every writing command accepts
`--dry-run`, which prints what it would do (a unified diff for file
changes) and writes nothing.

## inventory

`inventory <repo> [--json plan.json] [--md plan.md] [--title name]`

Read-only. Lists every construct of [mapping.md](mapping.md) it finds, with
files, line counts, entry and kind; the `next/*` imports by module; what the
kit does not cover, apart; an effort estimate per kind at the rates of the
first migration (an estimate, not a promise). Without `--json`/`--md` it
prints the Markdown.

## freeze-deps

`freeze-deps <repo> [--dry-run]`

Reads `pnpm-lock.yaml` (v5 to v9), `package-lock.json`/`npm-shrinkwrap.json`
(v1 to v3), `yarn.lock` (classic, berry) or `bun.lock`. Pins each direct
dependency of the root `package.json` to its resolved version (npm aliases
kept), writes root `overrides` for every package resolved to one version
(plus the old manager's plain overrides), and prints what it could not pin
(several versions, local, git or URL dependencies, selector overrides).
Idempotent.

## layout

`layout <repo> --project <name> [--apps-dir apps] [--drop-next-files] [--dry-run]`

Moves the app into `<apps-dir>/<name>/` (rules in [mapping.md](mapping.md),
M2), writes the project's `package.json`, `tsconfig.json`, `putnami.json`,
`src/main.ts`, `src/serve.ts`, the workspace root `package.json` and
`tsconfig.json`, re-roots the Biome config, adds the project to
`putnami.workspace.json` when it exists, and records everything in
`.next-to-putnami.json`, which the codemods and generators read.
`--drop-next-files` deletes `next.config.*`, `next-env.d.ts`, `vercel*.json`,
`.husky/`, a Tailwind-only PostCSS config and a `pnpm-workspace.yaml`
without packages. Run once.

## codemods

`codemods <repo> [name...] [--dry-run] [--drop-base-path NAME]`,
`codemods --list`

Runs the named codemods (all when none) in this order; each writes the kit
modules it needs (from `templates/`) when they are missing:

| Codemod | Entries | Does |
|---|---|---|
| `import-paths` | M2 | rewrites imports of moved files, keeping alias or relative style |
| `cwd-paths` | M2 | rebases cwd-relative path strings and CSS paths of moved files |
| `react-types` | M2 | `useRef<T>()` → `useRef<T>(undefined)` |
| `route-handlers` | M3, M4, X5 | `fetchHandler`, `Response`, 307 redirects, segment config dropped |
| `pages` | M11, X1, X2 | `page()`, `error()`, `notFound()` `.render()`; `await params` → `useParams()` |
| `next-imports` | M12, M13, M15 | compat navigation, link, image; `<form>`; `@vercel/functions` |
| `auth-imports` | M5, M6 | NextAuth module importers, `next-auth/react`, types; auth modules |
| `server-actions` | M8 | server module, endpoints, typed client stubs |
| `client-env` | M14 | `env` in client modules; `--drop-base-path` |
| `fetch-cache` | M16 | `fetchWithRevalidate` |
| `server-only` | M15 | drops `import "server-only"` |
| `prune-deps` | M15, M19 | drops Next-bound packages no file imports |

Every codemod is idempotent; its notes are the guided work it left. Without
a layout (no `.next-to-putnami.json`), they run in place, on the app's own
paths and alias.

## generate

`generate session-gate <repo> [--dry-run]`: `server/session-gate.ts` from
the middleware's `config.matcher`, its body copied as a comment to port;
registers it in `main.ts`.

`generate migrations <repo> [--dry-run]`: `server/migrations.ts` (Drizzle on
postgres-js) with the migrations folder and the database URL variable read
from the app's migrate script; registers it in `main.ts`.

## measure

`measure <repo> --oracle <rev> --reference <rev> --kit-tree <dir> [--md f] [--json f]`

Compares a kit run (`<dir>`, a worktree of `<rev oracle>` after the kit)
with a reference migration (`<rev reference>`), for every file the reference
moved, adapted, added or deleted: identical, close (and how), partial, not
handled, and the share of the reference's changed lines the kit reproduces.
For measuring the kit itself; a migration does not need it.
