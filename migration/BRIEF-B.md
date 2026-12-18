# Brief, phase B: a migration kit from Next.js to Putnami, extracted from phase A

Phase A migrated this app by hand and recorded every decision
(`migration/MAPPING.md`, `migration/FRICTIONS.md`, `migration/REPORT.md` on
the branch `work/adoring-thompson-4y8k45-phase-a`). Phase B turns that record
into a kit that an agent uses to migrate **any** Next.js App Router app to
Putnami TypeScript at a lower cost. Phase C will replay the migration of this
app from the oracle commit with the kit only, and compare its cost with phase
A; later, the kit will be used on a much larger app. Work autonomously to the
end: do not stop to ask questions, make the reasonable choice and log it.

## Rule one: generic, not a replay

The kit must not encode this app. No file names, routes, components or
business rules of the chatbot in the kit's code or skill; the chatbot appears
only in tests and examples. A kit that replays phase A would make phase C
meaningless. When a phase A decision was specific to this app, write the
general rule that led to it instead.

## What to build, in `migration/kit/`

1. **Inventory** (`inventory`): reads a Next.js repository and writes a
   migration plan, as JSON and as Markdown, without changing anything:
   - every construct of `MAPPING.md` it finds, with its files and line
     counts, the mapping entry it falls under and its kind (mechanical,
     guided, rewrite): route handlers by method, pages and layouts, route
     groups and their layouts, `loading`/`error`/`not-found` files, server
     actions and their call sites, middleware and its matcher, `next/*`
     imports by module, `next-auth` and other auth libraries, client modules
     that read `process.env`, `fetch` with `next` options, metadata and Open
     Graph images, fonts, images, Vercel packages, the package manager and
     its lockfile, the lint and TypeScript config;
   - what the kit does not know how to migrate, listed apart, so that a plan
     never hides a gap;
   - a rough effort estimate per kind, derived from phase A's costs, stated
     as an estimate.
2. **Dependency freeze** (`freeze-deps`): from the existing lockfile (pnpm,
   npm, yarn, bun), pins the direct dependencies and writes the overrides that
   keep every transitive version, so the move to the Putnami workspace changes
   no resolved version (phase A's costliest bug, F9 and F13). Prints what it
   could not pin.
3. **Codemods** (`codemods`), each runnable alone, idempotent, with a dry-run
   that prints the diff: the mechanical entries of `MAPPING.md` (route
   handlers, redirects, pages, `next/navigation`, `next/link`, `next/image`,
   `next/form`, client `process.env` reads, `fetch` with `next` options,
   server action call sites, import paths after the move). Use TypeScript AST
   transforms, not regular expressions, where the code shape varies.
4. **Templates** for what phase A wrote once per app: the compat modules
   (navigation, link, image), the `fetchHandler` adapter, the cookie session
   module and its client context, the session gate generated from a
   middleware matcher, one endpoint and one client stub per server action,
   the build-time migrations plugin. Each template says which Putnami version
   it was checked against.
5. **The skill** `skills/migrate-from-next/SKILL.md`, in the format of the
   skills a Putnami workspace installs under `.agents/skills/`, with its
   references beside it: the order of work (oracle first, then freeze, then
   layout, then codemods, then the guided and rewrite entries), the mapping
   table with each entry's rule and traps, the decision rules for the guided
   entries, how to run each kit command, and the known gaps of Putnami with
   their workaround, each marked as a workaround to remove when the framework
   fixes it (F2, F7, F12, F15 and any other of phase A).

Keep the kit self-contained: it runs with Bun from `migration/kit/` against a
path given on the command line, and its dependencies are its own.

## How to prove it

- **Unit tests** of the inventory and of each codemod, on small fixtures of
  your own (not copies of the chatbot), run by one command.
- **On this app**: run the inventory on the oracle commit `73550dd` and
  commit its plan as `migration/kit/examples/chatbot-plan.md`. Then, in a
  scratch worktree of `73550dd`, run `freeze-deps` and every codemod, and
  measure how much of phase A's diff they reproduce: for each file phase A
  moved, adapted or rewrote, is the codemod result identical, close (state
  how), or not handled. Report it as a table and a share of phase A's changed
  lines.
- **Generality**: run the inventory, read-only, on at least one other public
  Next.js App Router app. Try the `putnami/umami` repository first (branch
  `master`, clone it if your session can reach it); if it cannot, pick a
  public App Router example. Commit the plan in `migration/kit/examples/` and
  list what the inventory missed or misclassified when you read the code.
- Do not migrate the app again: that is phase C.

## What to record, in `migration/kit/`

- `FRICTIONS.md`, as in phase A, for what got in the way of building the kit
  (for example a Putnami behavior a template cannot work around).
- `REPORT.md`: what the kit covers (each `MAPPING.md` entry: inventory,
  codemod, template, skill-only, or not covered), the reproduction table on
  this app, the generality results, the timeline (UTC), and what phase C
  should measure.

## Delivery

- Start from the branch `work/adoring-thompson-4y8k45-phase-a` (phase A's
  result), and merge `work/adoring-thompson-4y8k45` into it first to get this
  brief.
- Commit and push on your branch at each milestone (inventory, freeze,
  codemods, templates, skill, report). Do not commit `node_modules`, scratch
  worktrees or cloned repositories.
- When done, open a draft pull request from your branch into
  `work/adoring-thompson-4y8k45-phase-a`, titled
  `migration: Next.js to Putnami kit (phase B)`.
- Write everything in the repository in English. No commit, pull request or
  file names an agent, a model or a session link.
