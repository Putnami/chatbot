# Known gaps of Putnami and their workarounds

Each workaround is temporary: the code that carries it names the friction
in a comment (`Workaround (F12)`), so that a search finds it when Putnami
fixes the gap. The numbers are those of the first migration's friction log.
Checked against `@putnami/*` 0.7.1 and Bun 1.4.5; re-check each one on a
newer version before applying it.

| Id | Gap | Workaround | Where the kit puts it | Remove when |
|---|---|---|---|---|
| F2 | An endpoint that returns a Fetch `Response` answers `200 {}`, silently | `toHttpResponse()` passes body stream, status and headers to an `HttpResponse` | `lib/http/fetch-handler.ts` | endpoints accept a Fetch `Response` |
| F3 | The workspace tsconfig is stricter than Next.js apps | the project tsconfig relaxes `noPropertyAccessFromIndexSignature`, `noImplicitReturns` | `layout` | never required; tighten when you want |
| F6 | `putnami init` in an existing repository fails on its first sync, naming an internal task property | ignore it; `layout` adds the project to `putnami.workspace.json` | skill step 4 | the CLI handles a workspace without a project |
| F7 | Layouts of route groups under one URL prefix overwrite each other and the root layout | group layouts become shells the root layout picks by path | [layouts.md](layouts.md) | layout routes are keyed by file path |
| F8 | The build's type step reports one error per file, may ignore the project's `lib`, emits declarations for an application | `tsc --noEmit -p <project>` to list errors; `DOM.Iterable` in the workspace tsconfig; `Array.from()` for DOM list spreads; direct dependency for TS2742 | skill step 8, `layout` | the step type-checks with the project's tsconfig |
| F9, F13 | The old lockfile is not read; transitive versions re-resolve and duplicate packages | `freeze-deps` | skill step 3 | `putnami init` migrates the lockfile |
| F10 | The session cookie secret must be 64 hex characters | derive it with SHA-256 from `AUTH_SECRET` | `server/session-secret.ts` | Putnami derives the key from any secret |
| F11 | The client bundle has no `process`; Next.js inlined `process.env` | `lib/env.ts`, publish public values in `window.__PUBLIC_ENV__` | codemod `client-env` | the client bundle defines public env values |
| F12 | The page CSP cannot be configured; it blocks inline library scripts, third-party hosts, `data:` fonts | the app middleware replaces the header of HTML responses | [services.md](services.md) | `react()` takes CSP options |
| F14 | The file storage backend's `url()` is a disk path; `/_storage/*` is shadowed by the page fallback | serve objects from an API route | [services.md](services.md) | `url()` answers the storage route and plugin routes win |
| F15 | Pages hydrate after `load` (page chunk not preloaded) | mount the interactive shell after hydration, settle delay | [layouts.md](layouts.md) | the page chunk is preloaded |
| F16 | `putnami init` adds its own Biome config; `putnami lint` fixes by default and formats generated files | keep the app's config as root `biome.json`, exclude generated folders, `--no-fix` first | `layout`, [tooling.md](tooling.md) | init keeps an existing config |
| F17 | The template's test asserts the template's page | replace it with tests of the app | skill step 9 | - |
