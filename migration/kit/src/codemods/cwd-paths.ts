// cwd-paths (M2): after `layout`, the server and the project's tools run from
// the project directory, not the repository root. Path strings that were
// relative to the root (`"./lib/db/migrations"`, `"app/globals.css"`,
// `".env.local"`) are rebased; CSS paths relative to a moved stylesheet are
// rebased too, a root `node_modules` becoming the project's (Bun's isolated
// linker installs the project's packages there).
import { posix } from "node:path";
import { ts, walk } from "../core/ast";
import { Editor } from "../core/edits";
import type { CodemodContext } from "./context";

export function cwdPaths(ctx: CodemodContext) {
  const state = ctx.state;
  if (!state) {
    ctx.note("no .next-to-putnami.json: run layout first; nothing to do");
    return;
  }
  const moves = state.moves;
  const inverse = new Map(Object.entries(moves).map(([a, b]) => [b, a]));
  const oldFiles = new Set(ctx.repo.files().map((f) => inverse.get(f) ?? f));
  const oldDirs = new Set<string>();
  for (const f of oldFiles) {
    let d = posix.dirname(f);
    while (d !== ".") {
      oldDirs.add(d);
      d = posix.dirname(d);
    }
  }
  const mapPath = (old: string): string | null => {
    if (moves[old]) return moves[old] as string;
    if (oldDirs.has(old)) {
      const sample = Object.keys(moves).find((k) => k.startsWith(`${old}/`));
      if (sample) {
        const target = moves[sample] as string;
        return target.slice(0, target.length - (sample.length - old.length));
      }
    }
    return null;
  };
  /** A root-relative path string of the old layout → the same path from the project directory. */
  const rebase = (value: string, allowEnv: boolean): string | null => {
    if (value.startsWith("/") || /^[a-z]+:/i.test(value) || value.includes("*")) return null;
    const clean = value.replace(/^\.\//, "").replace(/\/$/, "");
    if (!clean || clean.startsWith("..")) return null;
    const isEnv = allowEnv && /^\.env(\.[\w.-]+)?$/.test(clean);
    if (!isEnv && !(value.startsWith("./") || clean.includes("/") || /\.\w+$/.test(clean))) return null;
    if (!isEnv && !oldFiles.has(clean) && !oldDirs.has(clean)) return null;
    const target = isEnv ? clean : mapPath(clean);
    if (!target) return null;
    let rel = posix.relative(state.projectDir, target) + (value.endsWith("/") ? "/" : "");
    if (value.startsWith("./") && !rel.startsWith(".")) rel = `./${rel}`;
    return rel === value ? null : rel;
  };

  let count = 0;
  for (const [, newPath] of Object.entries(moves)) {
    if (!newPath.startsWith(`${state.projectDir}/`) || !ctx.exists(newPath)) continue;
    const text = ctx.read(newPath);
    const editor = new Editor(text);
    if (/\.(m|c)?(t|j)sx?$/.test(newPath)) {
      const sf = ctx.parse(newPath);
      walk(sf, (node) => {
        if (!(ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) return;
        const parent = node.parent;
        if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isExternalModuleReference(parent)) return;
        if (ts.isCallExpression(parent) && (parent.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(parent.expression) && parent.expression.text === "require"))) return;
        if (ts.isLiteralTypeNode(parent)) return;
        const allowEnv = ts.isPropertyAssignment(parent) && /^(path|envPath|dotenv)$/.test(parent.name.getText(sf));
        const next = rebase(node.text, allowEnv);
        if (next) {
          const q = node.getText(sf)[0];
          editor.replaceNode(sf, node, `${q}${next}${q}`);
          count++;
        }
      });
    } else if (newPath.endsWith(".json")) {
      for (const m of text.matchAll(/:\s*"([^"]+)"/g)) {
        const next = rebase(m[1] as string, false);
        if (next && m.index !== undefined) {
          const start = m.index + (m[0] as string).indexOf('"') + 1;
          editor.replace(start, start + (m[1] as string).length, next);
          count++;
        }
      }
    } else if (newPath.endsWith(".css")) {
      const oldPath = inverse.get(newPath) as string;
      for (const m of text.matchAll(/(@source|@import|@plugin|@config|url\()\s*["']?([^"')\s;]+)["']?/g)) {
        const value = m[2] as string;
        if (!value.startsWith(".")) continue;
        const resolved = posix.normalize(posix.join(posix.dirname(oldPath), value));
        let target: string | null = null;
        if (resolved.startsWith("node_modules/")) target = `${state.projectDir}/${resolved}`;
        else target = mapPath(resolved);
        if (!target) continue;
        let rel = posix.relative(posix.dirname(newPath), target);
        if (!rel.startsWith(".")) rel = `./${rel}`;
        if (rel === value || m.index === undefined) continue;
        const start = m.index + (m[0] as string).lastIndexOf(value);
        editor.replace(start, start + value.length, rel);
        count++;
      }
    }
    if (editor.changed) ctx.write(newPath, editor.apply());
  }
  if (count) ctx.note(`${count} path string(s) rebased on the project directory`);
}
