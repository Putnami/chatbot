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
