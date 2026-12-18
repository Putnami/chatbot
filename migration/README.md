# Migration experiment: this Next.js app to Putnami TypeScript

This fork migrates the Vercel AI chatbot from Next.js to Putnami TypeScript.
It is the first test of a migration process meant to be repeated on larger
apps: the manual run (phase A) records every decision, so that phase B can
turn the mechanical part into scripts and an agent skill, and phase C can
replay the migration with them and measure the gain.

| Phase | What | Output |
|---|---|---|
| A | Manual, instrumented migration | The migrated app, `FRICTIONS.md`, `MAPPING.md`, `REPORT.md` |
| B | Tooling extracted from A | An inventory script, codemods, a `migrate-from-next` skill |
| C | Replay of A with the tooling, from the same start | The same oracle green, at a lower cost |

The brief of phase A is [`BRIEF.md`](BRIEF.md), the brief of phase B
[`BRIEF-B.md`](BRIEF-B.md). Phase B's kit and its report are in
[`kit/`](kit/README.md).
