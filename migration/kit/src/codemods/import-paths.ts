// import-paths (M2): after `layout`, rewrites every import whose target moved
// (or whose importer moved, for relative imports), keeping the style of the
// specifier: alias stays alias, relative stays relative.
import { imports, ts } from "../core/ast";
import { Editor } from "../core/edits";
import { resolveSpecifier, specifierFor } from "../core/repo";
import type { CodemodContext } from "./context";

export function importPaths(ctx: CodemodContext) {
  const state = ctx.state;
  if (!state) {
    ctx.note("no .next-to-putnami.json: run layout first; nothing to do");
    return;
  }
  const moves = state.moves;
  const inverse = new Map(Object.entries(moves).map(([a, b]) => [b, a]));
  const current = ctx.repo.files();
  const oldFiles = new Set(current.map((f) => inverse.get(f) ?? f));
  // every source file of the repository: moved ones and the ones that stayed (tests)
  let rewritten = 0;
  for (const path of ctx.repo.sourceFiles()) {
    const oldPath = inverse.get(path) ?? path;
    const sf = ctx.parse(path);
    const editor = new Editor(ctx.read(path));
    for (const imp of imports(sf)) {
      const spec = imp.specifier;
      const oldTarget = resolveSpecifier(oldPath, spec, oldFiles, state.oldAliases);
      if (!oldTarget) continue;
      const newTarget = moves[oldTarget] ?? oldTarget;
      // does the specifier still reach the same file?
      const stillResolves = resolveSpecifier(path, spec, new Set(current), state.newAliases);
      if (stillResolves === newTarget) continue;
      const next = specifierFor(path, newTarget, spec, state.newAliases);
      if (next === spec) continue;
      const literal = literalOf(imp.node);
      if (!literal) continue;
      editor.replaceNode(sf, literal, JSON.stringify(next).replace(/^"|"$/g, (q) => (literal.getText(sf).startsWith("'") ? "'" : q)));
      rewritten++;
    }
    if (editor.changed) ctx.write(path, editor.apply());
  }
  if (rewritten) ctx.note(`${rewritten} import specifier(s) rewritten`);
}

function literalOf(node: ts.Node): ts.StringLiteral | undefined {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    return node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier : undefined;
  }
  if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) return node.arguments[0];
  return undefined;
}
