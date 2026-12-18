import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { renderMarkdown } from "../src/inventory/render";
import { inventory, type Plan } from "../src/inventory/scan";

const fixture = (name: string) => join(import.meta.dir, "fixtures", name);
const items = (plan: Plan, entry: string, construct: string) =>
  plan.findings.find((f) => f.entry === entry && f.construct === construct)?.items ?? [];
const unknown = (plan: Plan, construct: string) => plan.unknown.filter((u) => u.construct === construct);

describe("inventory, app/ layout", () => {
  const plan = inventory(fixture("basic"));

  test("reads the app shape", () => {
    expect(plan.app.appDir).toBe("app");
    expect(plan.app.srcRoot).toBe("");
    expect(plan.app.aliases).toEqual([{ prefix: "@/", target: "" }]);
    expect(plan.app.packageManager).toBe("pnpm@9.0.0");
    expect(plan.app.lockfile).toBe("pnpm-lock.yaml");
    expect(plan.app.routeHandlerPrefix).toBe("/api");
  });

  test("route handlers by method, with their URL and context use", () => {
    const handlers = items(plan, "M3", "route handlers").map((i) => i.detail);
    expect(handlers).toContain("GET, POST /api/items");
    expect(handlers).toContain("DELETE /api/items/:id (reads the context argument: params)");
    expect(items(plan, "M3", "route handler method GET").length).toBe(2);
    expect(items(plan, "M3", "route handler method POST").length).toBe(1);
    expect(items(plan, "X5", "route segment config").map((i) => i.detail)).toEqual(["maxDuration"]);
  });

  test("redirects, pages, layouts, error and loading files", () => {
    expect(items(plan, "M4", "NextResponse.redirect").map((i) => i.file).sort()).toEqual(["app/(shop)/api/items/route.ts", "middleware.ts"]);
    expect(items(plan, "M11", "pages").length).toBe(5);
    expect(items(plan, "X2", "page with server data").map((i) => i.file)).toEqual(["app/(shop)/orders/page.tsx"]);
    expect(items(plan, "X2", "page async only to read params/searchParams (codemod pages: hooks)").map((i) => i.file)).toEqual(["app/(shop)/products/[slug]/page.tsx"]);
    expect(items(plan, "M9", "root layout").length).toBe(1);
    expect(items(plan, "M9", "metadata export").length).toBe(1);
    expect(items(plan, "M10", "route group layout").map((i) => i.detail)).toEqual(["(shop)"]);
    expect(items(plan, "M10", "async server layout (data → layout.loader.ts)").length).toBe(1);
    expect(items(plan, "X1", "error file").length).toBe(1);
    expect(unknown(plan, "loading.tsx").length).toBe(1);
  });

  test("server actions, their call sites and next-auth", () => {
    expect(items(plan, "M8", "server actions").map((i) => i.detail)).toEqual(["login", "logout"]);
    expect(items(plan, "M8", "server action call sites")[0]).toEqual({
      file: "app/(account)/login/page.tsx",
      detail: "client importer of app/(account)/actions.ts",
    });
    expect(items(plan, "M5", "next-auth configuration (NextAuth(...))")[0]?.file).toBe("auth.ts");
    expect(items(plan, "M5", "importers of the next-auth module").map((i) => i.file).sort()).toEqual([
      "app/(account)/actions.ts",
      "app/(shop)/api/items/route.ts",
    ]);
    expect(items(plan, "M6", "next-auth/react imports").length).toBe(1);
  });

  test("middleware matcher", () => {
    expect(items(plan, "M7", "middleware")[0]?.detail).toBe(
      'matcher: ["/products/:path*","/api/items/:id","/((?!_next/static|favicon.ico).*)"]',
    );
  });

  test("next/* imports and client process.env", () => {
    const modules = Object.fromEntries(plan.nextImports.map((m) => [m.module, m.entry]));
    expect(modules["next/navigation"]).toBe("M12");
    expect(modules["next/form"]).toBe("M13");
    expect(modules["next/font/google"]).toBe("M15");
    expect(modules["next/headers"]).toBe("X3");
    // lib/config.ts is client code because a client component imports it
    const inlined = items(plan, "M14", "client process.env inlined by Next.js (NEXT_PUBLIC_* or next.config env): needs a value in the browser");
    expect(inlined.map((i) => `${i.file}:${i.detail}`)).toEqual(["lib/config.ts:NEXT_PUBLIC_API_URL"]);
    expect(items(plan, "M14", "client base path read (drop with codemod client-env --drop-base-path NAME)").length).toBe(1);
    expect(items(plan, "M14", "client process.env of a server-only variable (undefined in the browser, as under Next.js)")[0]?.detail).toBe("SECRET_KEY");
    expect(items(plan, "M16", "fetch with next options")[0]?.detail).toBe("{ revalidate: 60 }");
  });

  test("next.config keys, services, tooling", () => {
    const keys = items(plan, "M15", "next.config keys").map((i) => i.detail?.split(":")[0]);
    expect(keys).toEqual(["basePath", "env", "images"]);
    expect(unknown(plan, "next.config rewrites").length).toBe(1);
    expect(unknown(plan, "next.config someUnknownFlag").length).toBe(1);
    expect(items(plan, "M15", "Vercel packages")[0]?.detail).toBe("@vercel/analytics@^1.0.0");
    expect(items(plan, "M17", "build-time migrations")[0]?.detail).toBe("scripts.build: tsx lib/migrate.ts && next build");
    expect(items(plan, "M20", "lint config")[0]?.file).toBe("biome.json");
  });

  test("an estimate per kind", () => {
    expect(plan.estimate.totalMinutes).toBeGreaterThan(0);
    expect(plan.estimate.unknownMinutes).toBe(plan.unknown.length * 15);
    expect(Object.keys(plan.estimate.byKind).sort()).toEqual(["guided", "mechanical", "rewrite"]);
  });

  test("Markdown lists the gaps apart", () => {
    const md = renderMarkdown(plan);
    expect(md).toContain("## Not covered by the kit");
    expect(md).toContain("loading.tsx (1)");
    expect(md).toContain("| M3 | mechanical | route handlers | 3 |");
  });
});

describe("inventory, src/app layout", () => {
  const plan = inventory(fixture("src-layout"));

  test("reads src/app and a custom alias", () => {
    expect(plan.app.appDir).toBe("src/app");
    expect(plan.app.srcRoot).toBe("src");
    expect(plan.app.aliases).toEqual([{ prefix: "~/", target: "src/" }]);
    expect(plan.app.lockfile).toBe("package-lock.json");
  });

  test("route handlers outside /api change the mount", () => {
    expect(plan.app.routeHandlerPrefix).toBe("");
    expect(items(plan, "M3", "route handlers").map((i) => i.detail)).toContain("GET /feed.xml (outside /api)");
  });

  test("the gaps: parallel routes, next/cache, auth and i18n libraries, next.config headers", () => {
    expect(unknown(plan, "parallel route").length).toBe(1);
    expect(unknown(plan, "default.tsx (parallel routes)").length).toBe(1);
    expect(unknown(plan, "next/cache").length).toBe(1);
    expect(unknown(plan, "i18n library next-intl").length).toBe(1);
    expect(unknown(plan, "next.config headers").length).toBe(1);
  });

  test("server redirect() is guided; nested layouts and not-found are found", () => {
    expect(items(plan, "M4", "redirect()/notFound() in server code")[0]?.file).toBe("src/app/dashboard/page.tsx");
    expect(items(plan, "X4", "nested layout")[0]?.detail).toBe("/dashboard");
    expect(items(plan, "X1", "not-found file").length).toBe(1);
    expect(items(plan, "M15", "next.config keys").map((i) => i.detail?.split(":")[0])).toEqual(["output"]);
    expect(items(plan, "M20", "Next.js tooling packages")[0]?.detail).toBe("eslint-config-next@14.2.0: drop");
  });
});
