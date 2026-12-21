# Mapping: Next.js constructs to Putnami

Each entry records one construct the migration had to move, and who moved
it: `putnami next migrate` (tool), a manual fix after it, or a hand-written
replacement.

## M0: Oracle (before any migration change)
- Files: `tests/characterization/*.test.ts` (5 files, 53 tests), plus the
  existing `tests/e2e` (23 tests).
- Before: the E2E suite only, which passed even when the mock model errored
  (F4).
- After: HTTP contracts of every API route (status, body, ownership), the
  session gate and the guest sign-in, register/login/sign-out, the UI
  message stream protocol, votes, documents, suggestions, uploads,
  visibility and message editing (the two server actions), the model cookie.
- Kind: guided
- Cost: ~40 turns, ~45 minutes.
- Notes: the upload test accepts the storage failure the Next.js app gives
  without Vercel Blob credentials (500 `Upload failed`); with a working
  backend it requires 200 and checks that the url serves the same bytes.
  The auth pages render no toaster, so the auth tests pin the page a user
  lands on and the sidebar, not the toasts.
