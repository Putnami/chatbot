// Type-checks every template, rendered as the codemods write it, against an
// installed Putnami project: `bun scripts/check-templates.ts <project-dir>`,
// where <project-dir> has node_modules with @putnami/application, @putnami/web,
// react, drizzle-orm and postgres (a migrated app). Prints tsc's diagnostics.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { renderTemplate } from "../src/templates";

const project = resolve(process.argv[2] ?? ".");
const dir = mkdtempSync(join(process.env.KIT_TMP ?? tmpdir(), "kit-templates-"));
const files: Record<string, string> = {
  "src/lib/http/fetch-handler.ts": renderTemplate("http/fetch-handler.ts", {}),
  "src/lib/http/request.ts": renderTemplate("http/request.ts", {}),
  "src/lib/env.ts": renderTemplate("lib/env.ts", {}),
  "src/lib/cached-fetch.ts": renderTemplate("lib/cached-fetch.ts", {}),
  "src/lib/compat/navigation.ts": renderTemplate("compat/navigation.ts", {}),
  "src/lib/compat/link.tsx": renderTemplate("compat/link.tsx", {}),
  "src/lib/compat/image.tsx": renderTemplate("compat/image.tsx", {}),
  "src/lib/auth/types.ts": renderTemplate("auth/types.ts", {}),
  "src/lib/auth/server.ts": renderTemplate("auth/server.ts", {}),
  "src/lib/auth/client.tsx": renderTemplate("auth/client.tsx", {}),
  "src/api/auth/session/get.ts": renderTemplate("auth/session-endpoint.ts", {}),
  "src/api/auth/signout/post.ts": renderTemplate("auth/signout-endpoint.ts", {}),
  "src/server/session-secret.ts": renderTemplate("auth/session-secret.ts", {}),
  "src/lib/actions/call.ts": renderTemplate("actions/call.ts", {}),
  "src/lib/actions/server-action.ts": renderTemplate("actions/server-action.ts", {}),
  "src/server/migrations.ts": renderTemplate("server/migrations.ts", { migrationsFolder: "src/lib/db/migrations", databaseUrlEnv: "DATABASE_URL" }),
  "src/server/session-gate.ts": renderTemplate("server/session-gate.ts", { source: "middleware.ts", matcherJson: '["/api/:path*"]', matchers: "  /^\\/api(?:\\/[^\\/]+)*\\/?$/,", body: "  // {}" }),
  "src/main.ts": renderTemplate("workspace/main.ts", { apiUse: '.use(api({ prefix: "/api" }))\n    .use(api({ scanFolder: "routes" }))' }),
  "src/serve.ts": renderTemplate("workspace/serve.ts", {}),
  // a route handler and a server action endpoint, as the codemods write them
  "src/api/items/[id]/route.ts": 'import { fetchHandler } from "@/lib/http/fetch-handler";\n\nexport const DELETE = fetchHandler(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {\n  const { id } = await params;\n  return new Response(null, { status: 204, headers: { "x-deleted": id } });\n});\n',
  "src/server/demo-actions.ts": "export async function rename(id: string, name: string) {\n  return { id, name };\n}\nexport async function submit(_state: { ok: boolean }, form: FormData) {\n  return { ok: form.has(\"x\") };\n}\n",
  "src/api/actions/rename/post.ts": 'import { serverActionEndpoint } from "@/lib/actions/server-action";\nimport { rename } from "@/server/demo-actions";\n\nexport default serverActionEndpoint(rename);\n',
  "src/app/demo-actions.ts": 'import { callServerAction } from "@/lib/actions/call";\nimport type * as server from "@/server/demo-actions";\n\nexport function rename(\n  ...args: Parameters<typeof server.rename>\n): Promise<Awaited<ReturnType<typeof server.rename>>> {\n  return callServerAction("rename", args);\n}\n',
};
for (const [path, text] of Object.entries(files)) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}
const rootTsconfig = JSON.parse(readFileSync(join(import.meta.dir, "../templates/workspace/tsconfig.json"), "utf8"));
rootTsconfig.compilerOptions.paths = { "@/*": ["./src/*"] };
rootTsconfig.compilerOptions.noEmit = true;
rootTsconfig.compilerOptions.declaration = false;
rootTsconfig.include = ["src/**/*.ts", "src/**/*.tsx"];
writeFileSync(join(dir, "tsconfig.json"), JSON.stringify(rootTsconfig, null, 2));
symlinkSync(join(project, "node_modules"), join(dir, "node_modules"));
const tsc = join(project, "node_modules/typescript/bin/tsc");
try {
  execFileSync(process.execPath, [tsc, "-p", dir], { stdio: "pipe", encoding: "utf8" });
  console.log(`templates: ${Object.keys(files).length} files type-check against ${project}`);
  for (const p of ["@putnami/application", "@putnami/web"]) {
    console.log(`  ${p} ${JSON.parse(readFileSync(join(project, "node_modules", p, "package.json"), "utf8")).version}`);
  }
} catch (e) {
  console.log((e as { stdout?: string }).stdout ?? e);
  process.exitCode = 1;
}
