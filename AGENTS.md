# AGENTS.md

<!-- putnami:guidance v2 begin sha256:7b8dfe7dd9842ed37e72001b4a4135cfd2aac69af1c84c723b56dd678eaf1427 -->
This is a Putnami workspace.
- Build, test, lint, install, add dependencies, and generate with `./putnamiw` when present, otherwise `putnami`. Never call npm, bun, go, pip, or cargo directly for those. `lint` rewrites Go, TypeScript and Python files: to only check, as beside a running `serve`, pass `--fix=false`.
- While iterating, select the projects you changed with `--projects <a>,<b>`; unlike `--impacted`, it skips every project that depends on them. Before declaring work complete, run `putnami lint,test,build --impacted --enforce-coverage` once, when feasible.
- Discover code through the CLI, then grep: `putnami projects list|describe|owner|deps|why` for the project graph, `putnami context map|pack` to orient on the workspace or a project, and `putnami <verb> --impacted --dry-run` for what a change affects and which of its tasks the cache serves. Use grep for literal text.
- Before you write code for an app task, run `putnami context pack --task <name> --project <p>` first: one call prints the page `doc/build-a-<name>.md` of a `@putnami/*` package the project depends on, such as `web-app` of `@putnami/web` or `postgres-api` of `@putnami/database`, then the paths of its references; an unknown name lists the tasks the project's packages ship.
- Browser tests: `putnami test --projects <p> --e2e` serves the project, on a fresh database when it has one, and runs the Playwright suite of its `playwright.config.ts`, also one whose `testDir` is outside the workspace. Never start Playwright by hand.
- To build an HTTP API with Postgres, follow `doc/build-a-postgres-api.md` of `@putnami/database` (TypeScript, published at https://putnami.dev/docs/how-to/build-a-postgres-api-in-typescript), under the `node_modules` of a project that depends on it, which `putnami deps add @putnami/database --projects <p>` makes: the template, the framework docs, the database, migrations, tests and the Docker image.
- Framework reference: a project's own `AGENTS.md` first, when it has one, then `putnami context pack --project <p>`, which prints the path of the `AI.md` of each `@putnami/*` package the project depends on, with token estimates; each package ships its guides beside it, under `doc/`. https://putnami.dev/llms.txt indexes the docs, each page as Markdown.
- Skills and agents that an extension's agent content installs under `.agents/`, `.claude/` and `.codex/` are managed by Putnami. To customize one, copy it under another name; edited managed files are preserved and reported, never overwritten.
- Read `.agents/constraints.md` when it exists.
<!-- putnami:guidance v2 end -->
