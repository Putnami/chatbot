// client-env (M14): Next.js inlined `process.env.*` in client bundles; the
// client bundle of Putnami has no `process` (F11). In every module the client
// imports, `process.env.X` becomes `env.X` of `lib/env`. With
// `--drop-base-path NAME`, a base path variable is removed everywhere:
// `${process.env.NAME ?? ""}` in a template, `process.env.NAME ?? ""` elsewhere.
import { isProcessEnv, processEnvReads, ts, walk } from "../core/ast";
import { Editor, ensureNamedImport } from "../core/edits";
import type { CodemodContext } from "./context";

export function clientEnv(ctx: CodemodContext) {
  const drop = ctx.options.dropBasePath;
  const envPath = ctx.modulePath("lib/env.ts");
  const client = ctx.graph().clientModules();
  let reads = 0;
  let dropped = 0;
  for (const path of ctx.sourceFiles()) {
    if (path === envPath) continue;
    const sf = ctx.parse(path);
    const editor = new Editor(ctx.read(path));
    const handled = new Set<ts.Node>();
    if (drop) {
      walk(sf, (node) => {
        // `${process.env.NAME ?? ""}` inside a template literal
        if (ts.isTemplateSpan(node) && isBasePath(node.expression, drop)) {
          const head = node.parent as ts.TemplateExpression;
          const spans = head.templateSpans;
          const index = spans.indexOf(node);
          const prevEnd = index === 0 ? head.head.getEnd() : (spans[index - 1] as ts.TemplateSpan).literal.getEnd();
          // remove `${...}` and keep the literal text that follows
          editor.replace(prevEnd - 2, node.expression.getEnd() + 1, "");
          handled.add(node.expression);
          dropped++;
        } else if (isBasePath(node, drop) && ![...handled].some((h) => node.pos >= h.pos && node.end <= h.end) && !(node.parent && ts.isTemplateSpan(node.parent))) {
          if (ts.isBinaryExpression(node) || isEnvRead(node, drop)) {
            editor.replaceNode(sf, node, '""');
            handled.add(node);
            dropped++;
          }
        }
      });
    }
    if (client.has(path)) {
      for (const read of processEnvReads(sf)) {
        if ([...handled].some((h) => read.node.pos >= h.pos && read.node.end <= h.end)) continue;
        editor.replaceNode(sf, read.node.getChildAt(0, sf), "env");
        reads++;
      }
    }
    if (!editor.changed) continue;
    let out = editor.apply();
    if (client.has(path) && /\benv\.|\benv\[/.test(out) && !/import \{[^}]*\benv\b[^}]*\} from/.test(out)) {
      const sf2 = ts.createSourceFile(path, out, ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const ed2 = new Editor(out);
      ensureNamedImport(ed2, sf2, ctx.moduleImport("lib/env.ts"), "env");
      out = ed2.apply();
    }
    ctx.write(path, out);
  }
  if (reads) {
    ctx.ensureTemplate("lib/env.ts", "lib/env.ts");
    ctx.note(`${reads} client read(s) of process.env → env (undefined in the browser unless published in window.__PUBLIC_ENV__)`);
  }
  if (drop) ctx.note(`${dropped} use(s) of the base path ${drop} removed`);
}

function isEnvRead(node: ts.Node, name: string): boolean {
  return (
    (ts.isPropertyAccessExpression(node) && isProcessEnv(node.expression) && node.name.text === name) ||
    (ts.isElementAccessExpression(node) && isProcessEnv(node.expression) && ts.isStringLiteral(node.argumentExpression) && node.argumentExpression.text === name)
  );
}

/** `process.env.NAME`, `process.env.NAME ?? ""`, `process.env.NAME || ""`. */
function isBasePath(node: ts.Node, name: string): boolean {
  if (isEnvRead(node, name)) return true;
  if (ts.isParenthesizedExpression(node)) return isBasePath(node.expression, name);
  return (
    ts.isBinaryExpression(node) &&
    (node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken || node.operatorToken.kind === ts.SyntaxKind.BarBarToken) &&
    isEnvRead(node.left, name) &&
    (ts.isStringLiteral(node.right) || ts.isNoSubstitutionTemplateLiteral(node.right)) &&
    node.right.text === ""
  );
}
