# Mapping, Next.js to Putnami (tooling run)

Each entry says whether `putnami next plan` / `putnami next migrate` did it, or it was done by hand.

## M0: pre-migration change to the test harness (not a Next.js construct)
- Files: `lib/ai/providers.ts` (1), `playwright.config.ts` (1)
- Before: under `PLAYWRIGHT`, `getLanguageModel(modelId)` asked the mock provider for the real
  model id (`moonshotai/kimi-k2.5`); the mock only knows `chat-model`, so every chat answered
  with `{"type":"error","errorText":"Oops, an error occurred!"}`. The existing E2E suite was
  green anyway because it only checks that the assistant bubble has some text.
- After: every chat model id resolves to the mock `chat-model` under test, so the oracle can pin
  the real stream (text deltas, saved assistant message, votes on it).
- Kind: guided
- Cost: 2 turns, 5 minutes
- Notes: `playwright.config.ts` gains a `characterization` project and reads
  `PLAYWRIGHT_CHROMIUM_PATH` (F1). The oracle runs against Next.js with a local stand-in for
  the Vercel Blob API (`tests/support/fake-blob-server.mjs`, `VERCEL_BLOB_API_URL`), since there
  is no Vercel token. The UI upload test asserts the upload call, not the preview: `next/image`
  refuses the stand-in's host.
