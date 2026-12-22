# Mapping, phase A (third run with the `@putnami/next` tooling)

Each entry says whether `putnami next plan`/`migrate` produced it (tool),
or whether it was done by hand (manual), with the reason.

## M0: Oracle: what the characterization tests pin, and the test-side setup
- Files: `tests/e2e/contract.test.ts` (28 tests), `session.test.ts` (10), `stream.test.ts` (3), `upload.test.ts` (5), `flows.test.ts` (6), `tests/support/api.ts`, `tests/support/fake-blob-store.ts`, `tests/global-setup.ts`, `playwright.config.ts`
- Before: 23 tests (UI only; the chat tests passed on an error stream, see F3).
- After: 76 tests, green twice in a row on `next dev`.
- Kind: guided
- Cost: ~30 turns, 34 minutes (including F2 to F4).
- Notes: tests reach the app through HTTP and the browser only. Any 3xx counts as a redirect, `Location` is compared by path and query. The server command is `E2E_SERVER_COMMAND` (default `pnpm dev`). The blob store is a local stand-in started by `globalSetup`, reached by the Next.js app through `VERCEL_BLOB_API_URL`; a Putnami app with its own storage ignores it. Toasts on the auth pages never mount (no toaster in the `(auth)` layout): the tests pin the URL and the sidebar's user instead. The assistant message is saved with empty parts by the starting app: not pinned. The chat input's attachment preview is not pinned (next/image refuses the stand-in's host).
