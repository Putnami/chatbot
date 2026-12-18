# Frictions, phase B

What got in the way of building the kit, written when it happened. Times are
UTC, 18 December 2026.

## B1: The kit's own dependencies are installed with Bun, not the Putnami CLI
- When: 06:45
- Category: convention
- What happened: the workspace's `AGENTS.md` says to install with
  `putnami`, never `bun` directly; the brief says the kit is self-contained,
  runs with Bun from `migration/kit/` and has its own dependencies. The kit
  is not a project of the workspace (the root `workspaces` is `apps/*`), so
  `putnami install` does not see it.
- Cost: none beyond the decision.
- Decision: `bun install` in `migration/kit/` (two dependencies:
  `typescript` for the AST transforms, `diff` for the dry-run diffs). The kit
  is a tool run against other repositories, often before they are Putnami
  workspaces.
- Suggested fix: none; if the kit moves into Putnami, it becomes a package
  of the CLI.

## B2: pnpm 10+ lockfiles hold two YAML documents
- When: 06:55
- Category: tooling
- What happened: `pnpm-lock.yaml` of the oracle starts with a document of
  pnpm's own environment (`packageManagerDependencies`, the `@pnpm/exe.*`
  binaries), then `---` and the lockfile. A YAML parser returns both; reading
  the first one gave an empty tree. Phase A's script counted 709 single-version
  packages, 29 more than the app's tree: the pnpm binaries of the first
  document.
- Cost: 1 turn, 3 minutes.
- Workaround: `freeze-deps` reads the document whose root importer has the
  most dependencies.
- Suggested fix: none for Putnami.

## B3: Commit attribution lines against the brief
- When: 06:50
- Category: convention
- What happened: the session's default commit template adds a co-author
  line naming a model and a session link; the brief forbids naming an agent,
  a model or a session link in commits. The first milestone commit carried
  them and was amended before anything else was built on it.
- Cost: 1 turn.
- Decision: commits and the pull request carry no attribution lines.

## B4: The project template changes between Putnami releases
- When: 06:58
- Category: tooling
- What happened: `putnami projects create <name> --template typescript-web`
  today writes `typescript ^6.0.2` and `@putnami/ui`, and example pages, a
  layout and tests the migration then deletes; phase A's project (same
  0.7.1 packages, a few hours earlier) had neither. A layout built on the
  template's output would change with every release.
- Cost: 1 turn, 3 minutes.
- Decision: `layout` writes the project files itself (`package.json`,
  `putnami.json`, `tsconfig.json`, `main.ts`, `serve.ts`) from the kit's
  templates, checked against 0.7.1, and only adds the project to
  `putnami.workspace.json`. `putnami init` is still run first for the
  workspace files.
- Suggested fix: a `typescript-app` template without examples, for
  adopting existing code.

## B5: F6 is still there
- When: 06:57
- Category: error-message
- What happened: `putnami init --extension typescript` in a copy of the
  oracle failed on its first sync with the message phase A logged
  (`activation: workspace-once`). The workspace files it writes are there,
  so the kit carries on.
- Cost: none (known).
- Workaround: the skill says to expect it.

## B6: No documented way to route API handlers outside a prefix, or catch-alls
- When: 07:11
- Category: doc
- What happened: an app with route handlers both under `/api` and at other
  paths (feeds, tracking pixels, `/.well-known/`) needs two mounts. The docs
  show `api({ scanFolder })` and `api({ scanPath, prefix })` separately; a
  second `api()` with `scanFolder: "routes"` next to `api({ prefix: "/api" })`
  is the kit's reading of them, type-checked but not served in this phase.
  `[...param]` folders are documented for pages, not for `api()`.
- Cost: 1 turn.
- Workaround: `layout` uses the two mounts; the inventory reports catch-all
  route handlers as not covered.
- Suggested fix: a "several scan roots" example with `scanFolder`, and the
  catch-all rule of `api()`.

## B7: The client has no documented way to receive public configuration
- When: 07:00
- Category: doc
- What happened: F11 again, from the kit's side: a template cannot inline
  `NEXT_PUBLIC_*` values, and Putnami documents no hook that puts server
  configuration in the client before hydration. The `env` template reads
  `window.__PUBLIC_ENV__` and the skill tells the root layout to set it;
  that is a convention of the kit, not of Putnami.
- Cost: 1 turn.
- Suggested fix: a documented public configuration for the client (a
  `public` block of the config, serialized in the page), or `define` of
  public variables in the client build.

## B8: The reproduction measure compares text
- When: 07:05
- Category: tooling (of the kit)
- What happened: `measure` counts a template that does more than phase A's
  module (a compat module with more hooks, an action protocol with
  several arguments) as partial or not handled, and an import order Biome
  did not sort as differing lines. The share is a lower bound of what the
  kit reproduces in behavior.
- Decision: kept as is, stated in the report; phase C measures behavior
  (the oracle) and cost.
