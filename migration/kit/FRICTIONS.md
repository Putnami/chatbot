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
