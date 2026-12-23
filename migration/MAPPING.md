# Mapping: Next.js constructs to Putnami

Each entry records one Next.js construct and what it became. Entries say
whether `putnami next plan` / `putnami next migrate` produced the change or
it was done by hand.

## M0: Characterization oracle (before the migration)
- Files: `tests/contract.ts`, `tests/e2e/contract-*.test.ts` (4 files, 46
  tests), plus the 23 existing tests in `tests/e2e`.
- Before: the existing suite checks the UI only.
- After: the oracle also pins the HTTP contract of every API route (status,
  body shape, ownership checks), the UI message stream protocol of
  `/api/chat` (SSE, `x-vercel-ai-ui-message-stream: v1`, `start` ...
  `text-delta` ... `finish`, `[DONE]`, `data-chat-title`), the middleware
  redirects to the guest sign-in, the guest session, registration, login and
  logout, votes, documents and versions, suggestions, and file upload.
- Kind: rewrite (tests written by hand)
- Cost: ~25 turns, 19 minutes
- Notes:
  - Pinned as "3xx" rather than 307: the exact redirect status is a Next.js
    detail. The next-auth cookie names and `/api/auth/session` are not
    pinned either.
  - The auth pages render no toaster, so their error toasts are invisible;
    the tests pin what a user sees: the page stays, the user stays a guest.
  - Upload success needs a storage backend: on Next.js without a Vercel Blob
    token the route answers 500 `{ "error": "Upload failed" }`, which the test
    accepts; with a backend, it checks the stored bytes are served back.

## M0b: Oracle fix after the adoption (the one allowed change)
- Files: `tests/e2e/contract-auth.test.ts`, `playwright.config.ts`
- Before: submit right after `goto`; expect the sidebar to show the email
  right after sign-up.
- After: wait for `networkidle` before submitting; poll that `/login`
  redirects (signed in as a regular user), then load `/` and expect the
  email. `E2E_SERVER_COMMAND` selects the server under test.
- Kind: rewrite (tests)
- Cost: 6 turns, 15 minutes
- Notes: the change removes two hydration races of the Next.js app that no
  user notices once the page settles (see F6). The assertions are the same
  outcomes: signed in after sign-up and login, still a guest after a failed
  attempt.

## M1: Adoption: Next.js app at the root → `apps/chatbot` in a Putnami workspace
- Files: the whole app (moved by `putnami init --from next --channel canary`)
- Before: `app/`, `lib/`, `components/`, ... at the repository root.
- After: the app under `apps/chatbot` (a project with the `@putnami/next`
  extension, `putnami.json` disabling `lint` and `test`), the Playwright
  suite and `migration/` kept at the root, root `package.json` scripts
  forwarding to the app, `pnpm-workspace.yaml` listing `apps/chatbot`.
- Kind: mechanical (done by `init --from next`)
- Cost: 3 turns, 3 minutes
- Notes: by hand: `.husky/pre-commit` runs `lint-staged` in the app
  (`pnpm --dir apps/chatbot exec lint-staged`), as the skill's tooling
  reference says; `apps/chatbot/test-results` deleted (F5). `putnami
  build,test,lint` ran the app's Next.js build (49 s). Oracle green on the
  moved app.
