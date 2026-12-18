# Frictions, phase A (canary rerun)

Run on the `putnami` CLI 0.7.2 canary (`0.7.2-20261218123356-e1086d477`).
Start: 2026-12-18 13:57 UTC. Each entry is written when it happens.

## F1: no "Coming from Next.js" guide in the installed docs or on putnami.dev
- When: 2026-12-18 14:03 UTC (turn ~8)
- Category: doc
- What happened: `grep -ril "next.js"` over `node_modules/@putnami/*` finds
  nothing, and `https://putnami.dev/llms.txt` lists no page about Next.js or
  about migrating an app from another framework. `@putnami/web`'s
  `doc/migration-guide.md` is about Putnami's own React v1 to v2.
- Cost: ~1 turn, 3 min (searching), then the concepts are mapped by reading
  `AI.md` of `@putnami/web` and `@putnami/application` (about 26 KB).
- Workaround: map the constructs one by one from the two `AI.md` files.
- Suggested fix: a "Coming from Next.js" page: `app/**/route.ts` →
  `src/api/**/route.ts`, `page.tsx`/`layout.tsx` → `page()`/`layout()`,
  server actions → `action()` or endpoints, middleware → `.use()`/plugin,
  `next/navigation` → `useNavigate`/`useParams`, `next/link` → `Link to`.
