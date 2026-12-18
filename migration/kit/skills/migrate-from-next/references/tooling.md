# Dependencies, lint, TypeScript, styling (M19, M20, X7)

## Dependency freeze (M19)

- The workspace installs with Bun and never reads the old lockfile: every
  `^` range re-resolves to the newest version. Pinning the direct
  dependencies is not enough: transitive drifts duplicate packages (two
  copies of a library and of its plugins), which breaks at run time with no
  error (F9, F13).
- `kit freeze-deps <repo>` pins the direct dependencies and writes root
  `overrides` for every package the old lockfile resolved to a single
  version. Packages with several versions in the tree are reported and left
  to their ranges: check that none of them is a library that must be
  unique (React, a state library, a library and its plugins).
- Run it before the first install. If an install ran before, delete every
  `node_modules` and `bun.lock`: the `.bun` store keeps the versions of the
  first install.
- Some overrides name packages the migrated app no longer has (Next.js and
  its dependencies): harmless; prune them once the tree is final if you
  want a short list.
- Keep the old lockfile until the oracle is green, then delete it with
  `pnpm-workspace.yaml`, `.npmrc` entries of the old manager and the git
  hooks that called it (husky, lint-staged).

## TypeScript (M2, M20)

- The workspace tsconfig adds `noPropertyAccessFromIndexSignature` and
  `noImplicitReturns` to `strict` (F3): `layout` turns them off in the
  project's tsconfig. Turn them back on later if you want.
- `putnami build`'s type step reports one error per file and may ignore the
  project's `lib` (F8): run `tsc --noEmit -p <project>` to see every error;
  the workspace tsconfig template includes `DOM.Iterable`. Spreads of
  `FileList` or `DataTransferItemList` that still fail: `Array.from()`.
- When the build emits declarations and fails on types it "cannot name"
  (TS2742), add the package that owns them as a direct dependency.

## Lint (M20)

- `putnami init` may write its own `biome.json` next to the app's config,
  and `putnami lint` fixes by default (F16): keep the app's config as the
  root `biome.json` (`layout` re-roots its `files.includes`), exclude the
  generated `<project>/schema`, `<project>/infra` and `putnami.lock.json`,
  and run `putnami lint --no-fix` first.
- ESLint configs: `putnami lint` runs Biome; port the rules that matter or
  keep ESLint as a script.

## Styling (X7)

- Tailwind v4 through `@tailwindcss/postcss`: drop `postcss.config.*`
  (`layout --drop-next-files` does when Tailwind is its only plugin) and
  install `bun-plugin-tailwind` (`layout` adds it). The global stylesheet
  keeps `@import "tailwindcss"`; `@source` paths into `node_modules` point
  at the project's `node_modules` (codemod `cwd-paths`).
- Tailwind v3 (`tailwind.config.js`), PostCSS plugins (autoprefixer,
  preset-env), Sass: Bun's CSS build has no PostCSS step. Not covered.
- CSS Modules (`*.module.css`) work as in Next.js.

## Tests of the project (F17)

The template's test asserts its example page: replace it with tests of the
app (the session gate through `createTestApp`, `fetchHandler`, the error
answers).
