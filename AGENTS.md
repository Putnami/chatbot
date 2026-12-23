# AGENTS.md

<!-- putnami:guidance v2 begin sha256:de5edc4ff3f3c6ad1b847ee7ea17d3b8ddbff0c7ca4f616de3718f58fc4cafd9 -->
This is a Putnami workspace.
- Build, test, lint, install, add dependencies, and generate with `./putnamiw` when present, otherwise `putnami`. Never call npm, bun, go, pip, or cargo directly for those. `lint` rewrites Go, TypeScript and Python files: to only check, as beside a running `serve`, pass `--fix=false`.
- While iterating, select the projects you changed with `--projects <a>,<b>`; unlike `--impacted`, it skips every project that depends on them. Before declaring work complete, run `putnami lint,test,build --impacted` once, when feasible.
- Discover code through the CLI, then grep: `putnami projects list|describe|owner|deps|why` for the project graph, `putnami context map|pack` to orient on the workspace or a project, and `putnami <verb> --impacted --dry-run` for what a change affects and which of its tasks the cache serves. Use grep for literal text.
- Skills and agents that an extension's agent content installs under `.agents/`, `.claude/` and `.codex/` are managed by Putnami. To customize one, copy it under another name; edited managed files are preserved and reported, never overwritten.
- Read `.agents/constraints.md` when it exists.
<!-- putnami:guidance v2 end -->
