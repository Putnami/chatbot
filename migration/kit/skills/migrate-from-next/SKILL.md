---
name: migrate-from-next
description: Migrate a Next.js App Router app to a Putnami TypeScript workspace with the migration kit (inventory, dependency freeze, layout, codemods, templates), when asked to move a Next.js app to Putnami
---

# Migrate a Next.js app to Putnami

The kit lives in `migration/kit/` of the repository that ships it (or
wherever it was copied). It runs with Bun: `bun <kit>/bin/kit.ts <command>
<repo>`; install its two dependencies once with `bun install` in the kit's
folder. It reads and writes the repository you give it, never the kit.

The migration is done when the oracle (the characterization tests written
against the Next.js app) is green against the Putnami app, and
`putnami lint,test,build` passes. Everything else serves that.

## Order of work

Do the steps in this order. Each step names its reference.

1. **Plan.** `kit inventory <repo> --md plan.md --json plan.json`. Read
   "Not covered by the kit" first: each line is a decision the kit cannot
   make; settle it before you start, or accept the gap explicitly
   ([mapping.md](references/mapping.md) lists every entry, its rule and its
   traps).
2. **Oracle first, on Next.js.** Write or complete the characterization
   tests and get them green against the Next.js app before any change. They
   reach the app through HTTP and the browser only, so they survive the
   migration ([oracle.md](references/oracle.md)). Commit: this commit is the
   start of the migration.
3. **Freeze the dependencies.** `kit freeze-deps <repo>`, before the first
   Putnami install. Read what it could not pin. Never install before this
   step: re-resolved transitive versions break at run time, not at build
   time ([tooling.md](references/tooling.md)).
4. **Workspace and layout.** `putnami init --extension typescript` (its
   first sync fails in a repository without a project: expected, see F6 in
   [workarounds.md](references/workarounds.md)), then
   `kit layout <repo> --project <name> --drop-next-files --dry-run`, read the
   moves, run it without `--dry-run`.
5. **Codemods.** `kit codemods <repo> --dry-run [--drop-base-path NAME]`,
   read the diff and the notes, then run without `--dry-run`. Every note is
   a guided step left for you. Then the formatter: `putnami lint --no-fix`
   first (F16), then fix.
6. **Generators.** `kit generate session-gate <repo>` when the app has a
   middleware, `kit generate migrations <repo>` when its build ran database
   migrations.
7. **Guided and rewrite entries**, in this order: auth
   ([auth.md](references/auth.md)), middleware
   ([middleware.md](references/middleware.md)), server data in pages and
   layouts ([pages.md](references/pages.md),
   [layouts.md](references/layouts.md)), services and the rest
   ([services.md](references/services.md)). Then `kit codemods <repo>
   prune-deps` again.
8. **Build and run.** `putnami install` (wipe `node_modules` first if an
   install ran before the freeze), `tsc --noEmit -p <project>` to list every
   type error at once (F8), `putnami build --projects <name>`, serve, then
   the oracle. Fix the app, not the oracle; change a test only when it pins
   a duration or an implementation detail no user sees, and log why.
9. **Finish.** `putnami lint,test,build --impacted`, replace the
   template's tests with tests of the app, delete the old lockfile and the
   Next.js files left, and log every workaround you kept.

Log each friction when it happens (what, when, cost, workaround) and each
decision a guided entry needed: the next migration reads them.

## Kit commands

See [commands.md](references/commands.md) for every flag. In short:

| Command | Writes | Entry |
|---|---|---|
| `inventory <repo>` | nothing (the plan) | all |
| `freeze-deps <repo>` | root `package.json` (pins, overrides) | M19 |
| `layout <repo> --project <name>` | moves, manifests, tsconfig, Biome, `.next-to-putnami.json` | M2, M20 |
| `codemods <repo> [name...]` | the transformed sources, the kit modules they need | M3-M16, X1, X5 |
| `generate session-gate\|migrations <repo>` | `server/session-gate.ts`, `server/migrations.ts`, `main.ts` | M7, M17 |
| `measure <repo> --oracle --reference --kit-tree` | nothing (a comparison) | - |

Every writing command takes `--dry-run`, and every codemod is idempotent:
run it again after a fix.

## Rules

- Generic decisions only come from the references; when a construct is not
  in them, it is a gap: make the smallest change that keeps the oracle
  green, and log it.
- Keep the app's behavior, not its implementation: a cookie name, a redirect
  status or an absolute `Location` may change when no user sees it.
- Each workaround in the code says so in a comment that names the friction
  it works around, so that it can be removed when Putnami fixes it
  ([workarounds.md](references/workarounds.md)).
