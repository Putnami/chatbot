// pages (M11, X1): the default export of `page.tsx`, `error.tsx` and
// `not-found.tsx` becomes the matching builder of @putnami/web. Pages that
// need server data (async, or reading `params`/`searchParams` props) are
// left alone and reported: they need a loader (guided, X2).
import { hasModifier, imports, ts } from "../core/ast";
import { Editor, ensureNamedImport } from "../core/edits";
import type { CodemodContext } from "./context";

const BUILDERS: Record<string, string> = { page: "page", error: "error", "not-found": "notFound" };

export function pages(ctx: CodemodContext) {
  const appDir = ctx.appDir();
  if (!appDir) return;
  let done = 0;
  for (const path of ctx.sourceFiles()) {
    if (!path.startsWith(`${appDir}/`)) continue;
    const base = path.slice(path.lastIndexOf("/") + 1).replace(/\.(t|j)sx?$/, "");
    const builder = BUILDERS[base];
    if (!builder) continue;
    const result = transformDefaultExport(ctx, path, builder);
    if (result === "done") done++;
    else if (result !== "already") ctx.note(`${path}: ${result}`);
  }
  if (done) ctx.note(`${done} file(s) wrapped`);
}

export function transformDefaultExport(ctx: CodemodContext, path: string, builder: string): string {
  const text = ctx.read(path);
  const sf = ctx.parse(path);
  if (imports(sf).some((i) => i.specifier === "@putnami/web" && i.named.some((n) => n.name === builder))) return "already";
  const editor = new Editor(text);
  let fn: ts.FunctionLikeDeclaration | undefined;
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && hasModifier(stmt, ts.SyntaxKind.DefaultKeyword) && stmt.body) {
      fn = stmt;
      const exportStart = stmt.getStart(sf);
      const fnKeyword = stmt.getChildren(sf).find((c) => c.kind === ts.SyntaxKind.FunctionKeyword) as ts.Node;
      const problem = check(stmt, builder);
      if (problem) return problem;
      // `export default function X` → `export default page().render(function X`
      editor.replace(exportStart, fnKeyword.getStart(sf), `export default ${builder}().render(`);
      editor.insert(stmt.getEnd(), ");");
    } else if (ts.isExportAssignment(stmt) && !stmt.isExportEquals) {
      const e = stmt.expression;
      if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === "render") return "already";
      if (ts.isIdentifier(e)) {
        fn = findLocalFunction(sf, e.text);
        if (fn) {
          const problem = check(fn, builder);
          if (problem) return problem;
        }
      } else if (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) {
        fn = e;
        const problem = check(e, builder);
        if (problem) return problem;
      } else {
        return "default export is not a function: wrap it by hand";
      }
      editor.replaceNode(sf, e, `${builder}().render(${e.getText(sf)})`);
    }
  }
  if (!editor.changed) return "no default export function found";
  const out = editor.apply();
  const sf2 = ts.createSourceFile(path, out, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const editor2 = new Editor(out);
  ensureNamedImport(editor2, sf2, "@putnami/web", builder);
  ctx.write(path, editor2.apply());
  return "done";
}

function check(fn: ts.FunctionLikeDeclaration, builder: string): string | null {
  if (hasModifier(fn, ts.SyntaxKind.AsyncKeyword)) {
    return "async server component: move its data reads to a loader.ts and read them with useLoaderData() (X2), then wrap it";
  }
  if (fn.parameters.length > 0) {
    if (builder === "error") return "reads its props (error, reset): use useRouteError() (X1), then wrap it";
    return "reads its props (params, searchParams): use useParams() / useSearchParams() or a loader (X2), then wrap it";
  }
  return null;
}

function findLocalFunction(sf: ts.SourceFile, name: string): ts.FunctionLikeDeclaration | undefined {
  for (const s of sf.statements) {
    if (ts.isFunctionDeclaration(s) && s.name?.text === name) return s;
    if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) return d.initializer;
      }
    }
  }
  return undefined;
}
