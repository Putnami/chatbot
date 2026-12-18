// prune-deps (M15, M19): removes from the project manifest the packages that
// only make sense with Next.js or Vercel once no file imports them any more.
import { imports } from "../core/ast";
import type { PackageJson } from "../core/repo";
import type { CodemodContext } from "./context";

const NEXT_BOUND = [/^next$/, /^next-auth$/, /^@auth\//, /^@vercel\//, /^botid$/, /^eslint-config-next$/, /^@next\//, /^server-only$/, /^client-only$/];

export function pruneDeps(ctx: CodemodContext) {
  const manifest = ctx.state ? `${ctx.state.projectDir}/package.json` : "package.json";
  if (!ctx.exists(manifest)) return;
  const used = new Set<string>();
  for (const path of ctx.repo.sourceFiles()) {
    for (const imp of imports(ctx.parse(path))) {
      const s = imp.specifier;
      if (s.startsWith(".") || s.startsWith("node:")) continue;
      const parts = s.split("/");
      used.add(s.startsWith("@") ? `${parts[0]}/${parts[1]}` : (parts[0] as string));
    }
  }
  const text = ctx.read(manifest);
  const pkg = JSON.parse(text) as PackageJson;
  const removed: string[] = [];
  const kept: string[] = [];
  for (const group of ["dependencies", "devDependencies", "optionalDependencies"] as const) {
    const deps = pkg[group];
    if (!deps) continue;
    for (const name of Object.keys(deps)) {
      if (!NEXT_BOUND.some((re) => re.test(name))) continue;
      if (used.has(name)) kept.push(name);
      else {
        delete deps[name];
        removed.push(name);
      }
    }
  }
  if (removed.length) ctx.write(manifest, `${JSON.stringify(pkg, null, 2)}\n`);
  if (removed.length) ctx.note(`removed ${removed.join(", ")}`);
  if (kept.length) ctx.note(`still imported, kept: ${kept.join(", ")} (finish the guided steps, then run prune-deps again)`);
}
