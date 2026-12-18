import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { runCodemods } from "../src/codemods/index";
import { kebab, serverModuleName } from "../src/codemods/server-actions";
import { readState } from "../src/core/state";
import { generate, matcherToRegExp } from "../src/generate/index";
import { formatJson, layout } from "../src/layout/layout";
import { copyFixture, readJson, readText } from "./helpers";

const P = "apps/shop";
const S = `${P}/src`;

/** The basic fixture, laid out and run through every codemod. */
function migrated() {
  const dir = copyFixture("basic");
  layout(dir, { project: "shop", appsDir: "apps" });
  const run = runCodemods(dir, [], { dropBasePath: "NEXT_PUBLIC_BASE_PATH" });
  return { dir, run, read: (p: string) => readText(join(dir, p)) };
}

describe("layout", () => {
  const dir = copyFixture("basic");
  const result = layout(dir, { project: "shop", appsDir: "apps" });
  const moves = Object.fromEntries(result.moves);

  test("route handlers and their folders go to src/api, without groups or the /api segment", () => {
    expect(moves["app/(shop)/api/items/route.ts"]).toBe(`${S}/api/items/route.ts`);
    expect(moves["app/(shop)/api/items/queries.ts"]).toBe(`${S}/api/items/queries.ts`);
    expect(moves["app/(shop)/api/items/[id]/route.ts"]).toBe(`${S}/api/items/[id]/route.ts`);
    expect(moves["app/api/session/handler.ts"]).toBe(`${S}/api/session/handler.ts`);
    expect(result.state.apiPrefix).toBe("/api");
  });

  test("pages keep their groups; what the app imports goes to src; tests stay", () => {
    expect(moves["app/(shop)/products/[slug]/page.tsx"]).toBe(`${S}/app/(shop)/products/[slug]/page.tsx`);
    expect(moves["components/product-list.tsx"]).toBe(`${S}/components/product-list.tsx`);
    expect(moves["lib/migrations/0000_init.sql"]).toBe(`${S}/lib/migrations/0000_init.sql`);
    expect(moves["auth.ts"]).toBe(`${S}/auth.ts`);
    expect(moves["middleware.ts"]).toBe(`${S}/middleware.ts`);
    expect(moves["tests/home.e2e.ts"]).toBeUndefined();
    expect(moves["public/p.png"]).toBe(`${P}/public/p.png`);
    expect(moves["app/(shop)/opengraph-image.png"]).toBe(`${P}/public/opengraph-image.png`);
    expect(moves["drizzle.config.ts"]).toBe(`${P}/drizzle.config.ts`);
    expect(existsSync(join(dir, `${S}/api/items/route.ts`))).toBe(true);
    expect(existsSync(join(dir, "app"))).toBe(false);
  });

  test("manifests: the root keeps the test and lint tooling, the project the rest and Putnami", () => {
    const root = readJson(join(dir, "package.json"));
    const project = readJson(join(dir, `${P}/package.json`));
    expect(root.workspaces).toEqual(["apps/*"]);
    expect(Object.keys(root.devDependencies).sort()).toEqual(["@playwright/test", "typescript"]);
    expect(project.dependencies["@putnami/web"]).toBe("catalog:");
    expect(project.dependencies.next).toBe("15.0.0");
    expect(project.devDependencies["@types/react"]).toBe("^19.2.3");
    expect(project.devDependencies["bun-plugin-tailwind"]).toBeDefined();
    expect(project.scripts.dev).toBe("putnami-dev");
    expect(project.scripts.build).toBe("putnami-build");
  });

  test("tsconfig, biome, main.ts and the state file", () => {
    const tsconfig = readJson(join(dir, `${P}/tsconfig.json`));
    expect(tsconfig.extends).toBe("../../tsconfig.json");
    expect(tsconfig.compilerOptions.paths).toEqual({ "@/*": ["./src/*"] });
    expect(readText(join(dir, `${P}/tsconfig.json`))).toContain('"include": ["src/**/*.ts", "src/**/*.tsx", "test/**/*.ts", "test/**/*.tsx"]');
    expect(readText(join(dir, `${S}/main.ts`))).toContain('.use(api({ prefix: "/api" }))');
    const state = readState(dir);
    expect(state?.newAliases).toEqual([{ prefix: "@/", target: `${S}/` }]);
  });

  test("dry run moves nothing", () => {
    const d = copyFixture("basic");
    const r = layout(d, { project: "shop", appsDir: "apps", dryRun: true });
    expect(r.text).toContain("app/(shop)/api/items/route.ts → apps/shop/src/api/items/route.ts");
    expect(existsSync(join(d, "app/(shop)/api/items/route.ts"))).toBe(true);
    expect(existsSync(join(d, ".next-to-putnami.json"))).toBe(false);
  });

  test("formatJson inlines short arrays only", () => {
    expect(formatJson({ a: ["x", "y"], b: [{ c: 1 }] })).toBe('{\n  "a": ["x", "y"],\n  "b": [\n    {\n      "c": 1\n    }\n  ]\n}\n');
  });
});

describe("codemods after layout", () => {
  const { dir, run, read } = migrated();

  test("route-handlers: fetchHandler, Response, relative 307, segment config dropped", () => {
    expect(read(`${S}/api/items/route.ts`)).toBe(`import { auth } from "@/lib/auth/server";
import { fetchHandler } from "@/lib/http/fetch-handler";
import { listItems } from "./queries";

export const GET = fetchHandler(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const session = await auth();
  if (!session) {
    return new Response(null, { headers: { location: "/login" }, status: 307 });
  }
  return Response.json(await listItems(searchParams.get("q")));
});

export const POST = fetchHandler(async (request: Request) => {
  const body = await request.json();
  return Response.json(body, { status: 201 });
});
`);
    expect(read(`${S}/api/items/[id]/route.ts`)).toContain(
      "export const DELETE = fetchHandler(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {",
    );
    expect(read(`${S}/lib/http/fetch-handler.ts`)).toContain("export function fetchHandler");
    expect(run.text).toContain("GET is re-exported from another module");
  });

  test("pages: sync pages wrapped, pages that need data reported", () => {
    expect(read(`${S}/app/(shop)/page.tsx`)).toContain("export default page().render(function Page() {");
    expect(read(`${S}/app/(shop)/page.tsx`)).toMatch(/^import \{ page \} from "@putnami\/web";/);
    expect(read(`${S}/app/(shop)/products/page.tsx`)).toContain("export default page().render(ProductsPage);");
    expect(read(`${S}/app/(shop)/products/[slug]/page.tsx`)).toBe(`import { page } from "@putnami/web";
import { useParams } from "@/lib/compat/navigation";

export default page().render(function ProductPage() {
  const { slug } = useParams<{ slug: string }>();
  return <h1>{slug}</h1>;
});
`);
    expect(read(`${S}/app/(shop)/orders/page.tsx`)).toStartWith("export default async function");
    expect(run.text).toContain("orders/page.tsx: async server component");
    expect(read(`${S}/app/error.tsx`)).not.toContain("error().render");
  });

  test("next-imports: compat modules and a plain form", () => {
    const list = read(`${S}/components/product-list.tsx`);
    expect(list).toContain('import Image from "@/lib/compat/image";');
    expect(list).toContain('import { usePathname } from "@/lib/compat/navigation";');
    const login = read(`${S}/app/(account)/login/page.tsx`);
    expect(login).not.toContain("next/form");
    expect(login).toContain("<form action=");
    expect(login).toContain("</form>");
    expect(existsSync(join(dir, `${S}/lib/compat/navigation.ts`))).toBe(true);
  });

  test("auth-imports: the NextAuth module's importers and next-auth/react", () => {
    expect(read(`${S}/components/product-list.tsx`)).toContain('import { useSession } from "@/lib/auth/client";');
    expect(existsSync(join(dir, `${S}/lib/auth/server.ts`))).toBe(true);
    expect(existsSync(join(dir, `${S}/api/auth/session/get.ts`))).toBe(true);
    expect(read(`${P}/conf/.env.yaml`)).toContain("cookieSecret: ${SESSION_COOKIE_SECRET}");
    expect(read(`${S}/main.ts`)).toStartWith('import "./server/session-secret";');
    expect(run.text).toContain("imports signIn of the NextAuth module");
  });

  test("server-actions: server module, endpoints, typed client stub", () => {
    const server = read(`${S}/server/account-actions.ts`);
    expect(server).not.toContain("use server");
    expect(server).toContain("export async function login(formData: FormData)");
    expect(read(`${S}/api/actions/login/post.ts`)).toBe(
      'import { serverActionEndpoint } from "@/lib/actions/server-action";\nimport { login } from "@/server/account-actions";\n\nexport default serverActionEndpoint(login);\n',
    );
    const stub = read(`${S}/app/(account)/actions.ts`);
    expect(stub).toContain('import type * as server from "@/server/account-actions";');
    expect(stub).toContain('return callServerAction("login", args);');
    expect(read(`${S}/app/(account)/login/page.tsx`)).toContain('import { login } from "@/app/(account)/actions";');
  });

  test("client-env: env in client modules, the base path dropped", () => {
    const list = read(`${S}/components/product-list.tsx`);
    expect(list).toContain('env.NODE_ENV === "development"');
    expect(list).toContain("<a href={`/cart`}>cart</a>");
    expect(list).toContain('import { env } from "@/lib/env";');
    expect(read(`${S}/lib/config.ts`)).toContain("env.NEXT_PUBLIC_API_URL");
    // a server module keeps process.env
    expect(read(`${S}/auth.ts`)).not.toContain("env.");
  });

  test("fetch-cache, cwd-paths, react-types", () => {
    expect(read(`${S}/api/items/queries.ts`)).toContain("fetchWithRevalidate(`https://api.example.com/items?q=${q ?? \"\"}`, 60)");
    const drizzle = read(`${P}/drizzle.config.ts`);
    expect(drizzle).toContain('config({ path: "../../.env.local" });');
    expect(drizzle).toContain('schema: "./src/lib/schema.ts"');
    expect(drizzle).toContain('out: "./src/lib/migrations"');
    expect(read(`${S}/app/globals.css`)).toContain('@source "../../node_modules/some-ui/dist/index.js";');
    expect(read(`${S}/components/timer.tsx`)).toContain("useRef<number>(undefined)");
  });

  test("prune-deps removes unused Next-bound packages only", () => {
    const project = readJson(join(dir, `${P}/package.json`));
    expect(project.dependencies["@vercel/analytics"]).toBeUndefined();
    expect(project.dependencies.next).toBe("15.0.0");
  });

  test("idempotent: a second run changes nothing", () => {
    const again = runCodemods(dir, [], { dropBasePath: "NEXT_PUBLIC_BASE_PATH" });
    expect(again.changes).toEqual([]);
  });

  test("generate session-gate and migrations", () => {
    const gate = generate("session-gate", dir);
    const text = gate.files[`${S}/server/session-gate.ts`] as string;
    expect(text).toContain("/^\\/products(?:\\/[^\\/]+)*\\/?$/,");
    expect(text).toContain("//   if (!request.cookies.get(\"sid\")) {");
    expect(read(`${S}/main.ts`)).toContain(".use(http().use(sessionGate))");
    generate("migrations", dir);
    expect(read(`${S}/main.ts`)).toContain(".use(databaseMigrations())");
  });
});

describe("layout of a src/ app with route handlers outside /api", () => {
  test("/api handlers to src/api, the others to src/routes, a second scan root", () => {
    const dir = copyFixture("src-layout");
    const r = layout(dir, { project: "board", appsDir: "apps" });
    const moves = Object.fromEntries(r.moves);
    expect(moves["src/app/api/ping/route.ts"]).toBe("apps/board/src/api/ping/route.ts");
    expect(moves["src/app/feed.xml/route.ts"]).toBe("apps/board/src/routes/feed.xml/route.ts");
    expect(moves["src/lib/cache.ts"]).toBe("apps/board/src/lib/cache.ts");
    const main = readText(join(dir, "apps/board/src/main.ts"));
    expect(main).toContain('.use(api({ prefix: "/api" }))');
    expect(main).toContain('.use(api({ scanFolder: "routes" }))');
    expect(r.state.newAliases).toEqual([{ prefix: "~/", target: "apps/board/src/" }]);
    runCodemods(dir, ["route-handlers"], {});
    expect(readText(join(dir, "apps/board/src/routes/feed.xml/route.ts"))).toContain('import { fetchHandler } from "~/lib/http/fetch-handler";');
  });
});

describe("codemods one at a time, without layout", () => {
  test("dry run prints the diff and writes nothing", () => {
    const dir = copyFixture("src-layout");
    const before = readText(join(dir, "src/app/feed.xml/route.ts"));
    const r = runCodemods(dir, ["route-handlers"], { dryRun: true });
    expect(r.text).toContain("+export const GET = fetchHandler(async () => {");
    expect(r.text).toContain('-export const dynamic = "force-static";');
    expect(readText(join(dir, "src/app/feed.xml/route.ts"))).toBe(before);
  });

  test("in place on src/app with a custom alias", () => {
    const dir = copyFixture("src-layout");
    runCodemods(dir, ["route-handlers", "pages"], {});
    expect(readText(join(dir, "src/app/api/ping/route.ts"))).toContain('export const GET = fetchHandler(() => new Response("pong"));');
    expect(readText(join(dir, "src/app/api/ping/route.ts"))).toContain('import { fetchHandler } from "~/lib/http/fetch-handler";');
    expect(existsSync(join(dir, "src/lib/http/fetch-handler.ts"))).toBe(true);
    expect(readText(join(dir, "src/app/not-found.tsx"))).toContain("export default notFound().render(function NotFound() {");
  });

  test("unknown codemod names are refused", () => {
    expect(runCodemods(copyFixture("src-layout"), ["nope"], {}).ok).toBe(false);
  });
});

describe("helpers", () => {
  test("matcher syntax of Next.js to regular expressions", () => {
    const re = (m: string) => new RegExp(matcherToRegExp(m).slice(1, -1));
    expect(re("/api/:path*").test("/api")).toBe(true);
    expect(re("/api/:path*").test("/api/a/b")).toBe(true);
    expect(re("/chat/:id").test("/chat/1")).toBe(true);
    expect(re("/chat/:id").test("/chat/1/x")).toBe(false);
    expect(re("/docs/:slug+").test("/docs")).toBe(false);
    expect(re("/((?!_next/static|favicon.ico).*)").test("/favicon.ico")).toBe(false);
    expect(re("/((?!_next/static|favicon.ico).*)").test("/x")).toBe(true);
  });

  test("server action names", () => {
    expect(kebab("updateChatVisibility")).toBe("update-chat-visibility");
    expect(serverModuleName("app/(chat)/actions.ts")).toBe("chat-actions");
    expect(serverModuleName("lib/user/update.ts")).toBe("lib-user-update-actions");
  });
});
