// The constructs the kit knows, one per entry of phase A's MAPPING.md (M*) or
// added by the kit for constructs phase A did not meet (X*). Each entry says
// how the kit handles it and what phase A paid for it, the basis of the effort
// estimate.

export type Kind = "mechanical" | "guided" | "rewrite";
export type Coverage = "codemod" | "template" | "inventory" | "skill" | "none";

export type Entry = {
  id: string;
  title: string;
  kind: Kind;
  /** How the kit handles it: the command or the reference of the skill. */
  handledBy: string;
  coverage: Coverage[];
  /** Minutes paid once when the construct is present (phase A rates). */
  fixedMinutes: number;
  /** Minutes per item (file or occurrence) (phase A rates). */
  perItemMinutes: number;
};

export const CATALOG: Record<string, Entry> = {
  M1: {
    id: "M1",
    title: "Route handler returning a Fetch Response stream (AI SDK UI message stream, SSE)",
    kind: "mechanical",
    handledBy: "codemod route-handlers (fetchHandler passes the body stream through)",
    coverage: ["inventory", "codemod", "template"],
    fixedMinutes: 0,
    perItemMinutes: 0.5,
  },
  M2: {
    id: "M2",
    title: "Repository layout → Putnami workspace with one project",
    kind: "mechanical",
    handledBy: "command layout",
    coverage: ["inventory", "codemod"],
    fixedMinutes: 15,
    perItemMinutes: 0,
  },
  M3: {
    id: "M3",
    title: "Route handlers (`route.ts`) → `src/api/**/route.ts` wrapped in `fetchHandler`",
    kind: "mechanical",
    handledBy: "command layout (move), codemod route-handlers, template http/fetch-handler",
    coverage: ["inventory", "codemod", "template"],
    fixedMinutes: 2,
    perItemMinutes: 0.5,
  },
  M4: {
    id: "M4",
    title: "`NextResponse.redirect` and auth redirects → 307 `Response` with a relative `Location`",
    kind: "mechanical",
    handledBy: "codemod route-handlers",
    coverage: ["inventory", "codemod"],
    fixedMinutes: 0,
    perItemMinutes: 0.5,
  },
  M5: {
    id: "M5",
    title: "next-auth (server) → cookie sessions of `@putnami/application`",
    kind: "rewrite",
    handledBy: "templates auth/*, codemod auth-imports (call sites), skill reference auth.md",
    coverage: ["inventory", "template", "codemod", "skill"],
    fixedMinutes: 12,
    perItemMinutes: 0.3,
  },
  M6: {
    id: "M6",
    title: "`next-auth/react` → client session context fed by the root layout's loader",
    kind: "mechanical",
    handledBy: "codemod auth-imports, template auth/client",
    coverage: ["inventory", "codemod", "template"],
    fixedMinutes: 0,
    perItemMinutes: 0.3,
  },
  M7: {
    id: "M7",
    title: "Middleware (`middleware.ts` / `proxy.ts`) with a matcher → `http()` middleware",
    kind: "guided",
    handledBy: "command generate session-gate (matcher → path test), skill reference middleware.md",
    coverage: ["inventory", "template", "skill"],
    fixedMinutes: 5,
    perItemMinutes: 0,
  },
  M8: {
    id: "M8",
    title: "Server actions (`\"use server\"`) → `POST /api/actions/<name>` endpoints and client stubs",
    kind: "mechanical",
    handledBy: "command generate server-actions, codemod server-action-calls",
    coverage: ["inventory", "template", "codemod"],
    fixedMinutes: 2,
    perItemMinutes: 1,
  },
  M9: {
    id: "M9",
    title: "Root layout, metadata, viewport, Open Graph files → `layout().render()` with `<Lang>`, `<Title>`, `<Meta>`",
    kind: "guided",
    handledBy: "skill reference layouts.md",
    coverage: ["inventory", "skill"],
    fixedMinutes: 5,
    perItemMinutes: 0.5,
  },
  M10: {
    id: "M10",
    title: "Route group layouts → shells chosen by the root layout (F7 workaround)",
    kind: "guided",
    handledBy: "skill reference layouts.md",
    coverage: ["inventory", "skill"],
    fixedMinutes: 0,
    perItemMinutes: 5,
  },
  M11: {
    id: "M11",
    title: "Pages (`export default function Page`) → `page().render(...)`",
    kind: "mechanical",
    handledBy: "codemod pages",
    coverage: ["inventory", "codemod"],
    fixedMinutes: 0,
    perItemMinutes: 0.5,
  },
  M12: {
    id: "M12",
    title: "`next/navigation` → compat module on the router of `@putnami/web`",
    kind: "mechanical",
    handledBy: "codemod next-imports, template compat/navigation",
    coverage: ["inventory", "codemod", "template"],
    fixedMinutes: 3,
    perItemMinutes: 0.25,
  },
  M13: {
    id: "M13",
    title: "`next/link`, `next/image`, `next/form` → compat `Link`, plain `<img>`, plain `<form>`",
    kind: "mechanical",
    handledBy: "codemod next-imports, templates compat/link, compat/image",
    coverage: ["inventory", "codemod", "template"],
    fixedMinutes: 0,
    perItemMinutes: 0.25,
  },
  M14: {
    id: "M14",
    title: "`process.env` reads in client modules → `env` of `@/lib/env` (base path dropped)",
    kind: "mechanical",
    handledBy: "codemod client-env, template env",
    coverage: ["inventory", "codemod", "template"],
    fixedMinutes: 4,
    perItemMinutes: 0.1,
  },
  M15: {
    id: "M15",
    title: "Vercel and Next.js services (`@vercel/*`, `after`, `next/font`, `next/script`, `server-only`, `next.config`, instrumentation)",
    kind: "guided",
    handledBy: "skill reference services.md, template http/request",
    coverage: ["inventory", "template", "skill"],
    fixedMinutes: 2,
    perItemMinutes: 1,
  },
  M16: {
    id: "M16",
    title: "`fetch(url, { next: { revalidate } })` → `fetchWithRevalidate(url, seconds)`",
    kind: "mechanical",
    handledBy: "codemod fetch-cache, template cached-fetch",
    coverage: ["inventory", "codemod", "template"],
    fixedMinutes: 0,
    perItemMinutes: 1,
  },
  M17: {
    id: "M17",
    title: "Build-time database migrations → a plugin with a `migrate()` hook",
    kind: "guided",
    handledBy: "template server/migrations (Drizzle), skill reference services.md",
    coverage: ["inventory", "template", "skill"],
    fixedMinutes: 0,
    perItemMinutes: 2,
  },
  M18: {
    id: "M18",
    title: "Server-rendered shell streamed behind Suspense → mounted after hydration (F15 workaround)",
    kind: "guided",
    handledBy: "skill reference layouts.md (apply only when the oracle shows hydration races)",
    coverage: ["inventory", "skill"],
    fixedMinutes: 25,
    perItemMinutes: 0,
  },
  M19: {
    id: "M19",
    title: "Package manager and lockfile → Bun with every resolved version kept",
    kind: "mechanical",
    handledBy: "command freeze-deps",
    coverage: ["inventory", "codemod"],
    fixedMinutes: 30,
    perItemMinutes: 0,
  },
  M20: {
    id: "M20",
    title: "Lint and TypeScript config → `putnami lint` with the app's config",
    kind: "mechanical",
    handledBy: "command layout (tsconfig), skill reference tooling.md",
    coverage: ["inventory", "skill"],
    fixedMinutes: 10,
    perItemMinutes: 0,
  },
  X1: {
    id: "X1",
    title: "`error.tsx` / `not-found.tsx` → `error().render()` / `notFound().render()`",
    kind: "mechanical",
    handledBy: "codemod pages",
    coverage: ["inventory", "codemod"],
    fixedMinutes: 0,
    perItemMinutes: 0.5,
  },
  X2: {
    id: "X2",
    title: "Async server pages and pages reading `params` / `searchParams` → a `loader.ts` and `useLoaderData()` / `useParams()`",
    kind: "guided",
    handledBy: "codemod pages (props only awaited), skill reference pages.md",
    coverage: ["inventory", "codemod", "skill"],
    fixedMinutes: 0,
    perItemMinutes: 3,
  },
  X3: {
    id: "X3",
    title: "`next/headers` (`cookies()`, `headers()`) in server code → request context in a loader or endpoint",
    kind: "guided",
    handledBy: "skill reference pages.md",
    coverage: ["inventory", "skill"],
    fixedMinutes: 0,
    perItemMinutes: 2,
  },
  X4: {
    id: "X4",
    title: "Nested layouts outside route groups → `layout().render()` with `<Outlet />`",
    kind: "guided",
    handledBy: "skill reference layouts.md",
    coverage: ["inventory", "skill"],
    fixedMinutes: 0,
    perItemMinutes: 2,
  },
  X5: {
    id: "X5",
    title: "Route segment config exports (`maxDuration`, `dynamic`, `runtime`, `revalidate`...) → dropped",
    kind: "mechanical",
    handledBy: "codemod route-handlers (drops them in route files), skill reference pages.md",
    coverage: ["inventory", "codemod"],
    fixedMinutes: 0,
    perItemMinutes: 0.1,
  },
  X6: {
    id: "X6",
    title: "`next/dynamic` → `React.lazy` with `Suspense` (`ssr: false`: mount after hydration)",
    kind: "guided",
    handledBy: "skill reference services.md",
    coverage: ["inventory", "skill"],
    fixedMinutes: 0,
    perItemMinutes: 1,
  },
  X7: {
    id: "X7",
    title: "Tailwind through PostCSS → `bun-plugin-tailwind`; CSS Modules kept",
    kind: "mechanical",
    handledBy: "skill reference tooling.md",
    coverage: ["inventory", "skill"],
    fixedMinutes: 2,
    perItemMinutes: 0,
  },
};

/** Effort for a construct the kit does not know, per item (a guess). */
export const UNKNOWN_MINUTES_PER_ITEM = 15;
