# Brief, phase A: migrate the chatbot from Next.js to Putnami TypeScript

You migrate this application, as it stands on this branch, from Next.js to
Putnami TypeScript, at the lowest cost that keeps its behavior. Work
autonomously to the end: do not stop to ask questions, make the reasonable
choice and log it.

## Principle: replace only what is tied to Next.js

The migration is the cost of leaving Next.js, not a rewrite. Keep, as they
are, the libraries that do not depend on Next.js: the AI SDK (`ai`,
`@ai-sdk/*`) and its React hooks, Drizzle and its schema and queries, the
editors (ProseMirror, CodeMirror), the UI kit (Radix, shadcn components,
Tailwind), SWR, and the app's own components and helpers. Replace:

- the App Router: layouts, pages, server components, `loading`/`error` files;
- route handlers (`app/**/route.ts`) and server actions (`'use server'`);
- the middleware (`proxy.ts`);
- `next-auth` (credentials and guest sessions);
- `next/*` imports: `next/navigation`, `next/link`, `next/image`,
  `next/font`, `next/server`, `next/headers`, metadata and Open Graph images,
  `next-themes` where it relies on Next.js;
- the Vercel services: `@vercel/blob` (use `@putnami/storage`, with a local
  backend), `@vercel/functions`, `botid`, `@vercel/analytics`, `@vercel/otel`
  (drop or replace with what Putnami offers; log each choice).

Moving Drizzle to `@putnami/database` is out of scope: if Putnami needs a
database plugin for its own features, wire Drizzle to the same database and
log what that cost.

When the migration ends, `next`, `next-auth` and the `@vercel/*` packages are
no longer dependencies, and no file imports them.

## Order of work

1. **Streaming spike, first.** `useChat` posts to `/api/chat` and reads the AI
   SDK's UI message stream from the `Response` the route returns. Prove, in a
   throwaway Putnami workspace or directly in the migration, that a Putnami
   endpoint can serve that stream to `useChat`, with the mock models. Log the
   result as the first entry of `MAPPING.md`. If the framework cannot do it,
   log a friction of category `missing-feature` with what is missing, use the
   smallest workaround, and go on.
2. **Characterization tests, on Next.js, before any migration change.** Make
   the existing Playwright suite (`tests/e2e`, mock models) run green against
   the Next.js app as it is. Then add tests that pin the behavior the
   migration must keep and that the suite does not cover: the HTTP contract of
   each API route (status, body shape, auth), the chat stream protocol, the
   guest session and the redirects of the middleware, votes, documents and
   suggestions, file upload. Run them green on Next.js and commit them
   (milestone "oracle"). From then on, the tests do not change: the migrated
   app passes them as they are. If one turns out to pin a Next.js detail no
   user could see, you may change it once, and log why in `MAPPING.md`.
3. **Migration.** Turn the repository into a Putnami workspace and move the
   app into it; choose the layout and log it. Use the `putnami` CLI as the
   workspace's `AGENTS.md` says. Commit at each milestone.
4. **Done**: see below, then write `REPORT.md`.

## Done means

1. The whole oracle (the existing E2E suite and your characterization tests)
   passes against the migrated app, unchanged since the "oracle" commit.
2. `putnami lint,test,build` passes, and a production build runs and serves
   the oracle.
3. No dependency on `next`, `next-auth` or `@vercel/*` remains.

## Environment

- PostgreSQL 16 binaries are in `/usr/lib/postgresql/16/bin`; there is no
  Docker. Run a local server yourself (initdb as the `postgres` user, in a
  directory that user can write). Redis is optional in this app: run without
  it, or install it if a behavior under test needs it, and log the choice.
- There is no AI provider key: the tests run on the mock models
  (`lib/ai/models.mock.ts`, on when `PLAYWRIGHT` is set).
- Chromium and Playwright are pre-installed (see your system prompt).
- The `putnami` CLI is installed. Learn Putnami only from what the workspace,
  the CLI, the installed packages and https://putnami.dev give you, not from
  the Putnami framework's own source repository.

## What to record, as you go, in `migration/`

`FRICTIONS.md`: one entry per friction, written when it happens, in this
format:

```
## F<n>: <one-line title>
- When: <UTC time> (turn ~<n>)
- Category: doc | error-message | missing-feature | tooling | convention | environment
- What happened: <facts, the command or file, the error text>
- Cost: <turns and minutes lost, roughly>
- Workaround: <what you did>
- Suggested fix: <what the framework or its docs should change>
```

`MAPPING.md`: one entry per Next.js construct you migrate, the main input of
phase B:

```
## M<n>: <Next.js construct> → <Putnami construct>
- Files: <the Next.js files where it appears, how many>
- Before: <a short excerpt>
- After: <a short excerpt>
- Kind: mechanical (a script could do it) | guided (a rule with a judgment) | rewrite
- Cost: <turns and minutes>
- Notes: <traps, order constraints, what a codemod would need to know>
```

`REPORT.md`, written at the end:

- Results: the oracle (passed / failed / skipped, by suite), lint, tests,
  build.
- Timeline, UTC times of: start, spike result, oracle green on Next.js,
  first page served by Putnami, chat streaming in Putnami, oracle fully green
  on Putnami, end.
- Reuse: the files of the starting commit, counted as unchanged, moved
  unchanged, adapted, rewritten or deleted, with the command you used
  (for example `git diff --stat -M <start>..HEAD`), and the lines added and
  removed outside tests.
- Learning: what you read or ran to learn Putnami, with a rough size of each.
- What you could not migrate, and why.
- What a migration tool should do first, in your view, from what you met.

## Delivery

- Commit and push on your branch at each milestone: spike, oracle, first
  Putnami page, chat streaming, oracle green, report. Do not commit
  `node_modules`, build outputs, databases or test reports.
- When done, open a draft pull request from your branch into
  `work/adoring-thompson-4y8k45`, titled `migration: chatbot from Next.js to Putnami (phase A)`.
- Write everything in the repository in English. No commit, pull request or
  file names an agent, a model or a session link.
