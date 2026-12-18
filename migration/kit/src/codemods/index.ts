// The codemods, in the order they run. Each is idempotent: a second run
// changes nothing. With --dry-run they print the diff and write nothing.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { unifiedDiff } from "../core/edits";
import { authImports } from "./auth-imports";
import { cwdPaths } from "./cwd-paths";
import { reactTypes } from "./react-types";
import { clientEnv } from "./client-env";
import { type CodemodContext, CodemodContext as Ctx, type CodemodOptions } from "./context";
import { fetchCache } from "./fetch-cache";
import { importPaths } from "./import-paths";
import { nextImports } from "./next-imports";
import { pages } from "./pages";
import { pruneDeps } from "./prune-deps";
import { routeHandlers } from "./route-handlers";
import { serverActions } from "./server-actions";
import { serverOnly } from "./server-only";

export type Codemod = {
  name: string;
  entries: string[];
  description: string;
  run: (ctx: CodemodContext) => void;
};

export const CODEMODS: Codemod[] = [
  { name: "import-paths", entries: ["M2"], description: "rewrites imports of moved files (reads .next-to-putnami.json)", run: importPaths },
  { name: "cwd-paths", entries: ["M2"], description: "rebases path strings of moved files: cwd-relative paths (the server runs from the project directory), CSS paths into node_modules", run: cwdPaths },
  { name: "react-types", entries: ["M2"], description: "useRef<T>() → useRef<T>(undefined) for the React 19 types", run: reactTypes },
  { name: "route-handlers", entries: ["M3", "M4", "X5"], description: "route handlers → fetchHandler; NextResponse → Response; redirects → 307; segment config dropped", run: routeHandlers },
  { name: "pages", entries: ["M11", "X1", "X2"], description: "page/error/not-found default exports → page()/error()/notFound().render(); await params → useParams()", run: pages },
  { name: "next-imports", entries: ["M12", "M13", "M15"], description: "next/navigation, next/link, next/image → compat modules; next/form → <form>; @vercel/functions → lib/http/request", run: nextImports },
  { name: "auth-imports", entries: ["M5", "M6"], description: "importers of the NextAuth module, next-auth/react and next-auth types → lib/auth/*", run: authImports },
  { name: "server-actions", entries: ["M8"], description: "\"use server\" modules → server module + POST /api/actions/<name> endpoints + client stubs at the old path", run: serverActions },
  { name: "client-env", entries: ["M14"], description: "process.env in client modules → env of lib/env; --drop-base-path NAME removes a base path variable", run: clientEnv },
  { name: "fetch-cache", entries: ["M16"], description: "fetch(url, { next: { revalidate } }) → fetchWithRevalidate(url, seconds)", run: fetchCache },
  { name: "server-only", entries: ["M15"], description: "removes import \"server-only\" (it throws under Bun)", run: serverOnly },
  { name: "prune-deps", entries: ["M15", "M19"], description: "removes next, next-auth, @vercel/* and other Next-bound packages no file imports any more", run: pruneDeps },
];

export function runCodemods(root: string, names: string[], options: CodemodOptions) {
  const unknownNames = names.filter((n) => !CODEMODS.some((c) => c.name === n));
  if (unknownNames.length) {
    return { ok: false, text: `unknown codemod(s): ${unknownNames.join(", ")}; --list lists them`, changes: [] };
  }
  const selected = names.length ? CODEMODS.filter((c) => names.includes(c.name)) : CODEMODS;
  const out: string[] = [];
  const allChanges: { codemod: string; path: string; before: string | null; after: string | null }[] = [];
  let carried = new Map<string, string | null>();
  for (const codemod of selected) {
    const ctx = new Ctx(root, options);
    for (const [k, v] of carried) ctx.pending.set(k, v);
    const before = new Map(ctx.pending);
    codemod.run(ctx);
    const changed = [...ctx.pending.entries()].filter(([k, v]) => before.get(k) !== v);
    out.push(`${codemod.name} (${codemod.entries.join(", ")}): ${changed.length} file(s) changed`);
    for (const n of ctx.notes) out.push(`  - ${n}`);
    for (const [path, after] of changed) {
      const prev = before.has(path) ? (before.get(path) as string | null) : ctx.original(path);
      allChanges.push({ codemod: codemod.name, path, before: prev, after });
      if (options.dryRun) out.push(unifiedDiff(path, prev ?? "", after ?? ""));
    }
    if (options.dryRun) {
      carried = ctx.pending;
    } else {
      for (const [path, text] of changed) {
        const abs = join(root, path);
        if (text === null) rmSync(abs, { force: true });
        else {
          mkdirSync(dirname(abs), { recursive: true });
          writeFileSync(abs, text);
        }
      }
    }
  }
  if (options.dryRun) out.push("(dry run: nothing written)");
  return { ok: true, text: out.join("\n"), changes: allChanges };
}
