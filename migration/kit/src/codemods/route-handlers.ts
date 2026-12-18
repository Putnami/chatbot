// route-handlers (M3, M4, X5): a Next.js route handler is a Fetch function,
// `(request: Request, context) => Response`. Putnami's `route.ts` takes the
// same named exports; `fetchHandler` adapts each to an endpoint (and passes
// the Fetch Response through: F2). NextResponse/NextRequest become their Fetch
// equivalents, redirects a 307 with a relative Location, and route segment
// config exports are dropped.
import { exportsOf, imports, ts, walk } from "../core/ast";
import { Editor, insertImportLine, quoteOf, semiOf } from "../core/edits";
import { HTTP_METHODS, SEGMENT_CONFIG } from "../core/routes";
import type { CodemodContext } from "./context";

export function routeHandlers(ctx: CodemodContext) {
  const files = ctx.sourceFiles().filter((f) => /(^|\/)route\.(t|j)sx?$/.test(f) && isRouteFile(ctx, f));
  let wrapped = 0;
  for (const path of files) {
    const result = transformRouteHandler(ctx, path);
    wrapped += result.wrapped;
    for (const n of result.notes) ctx.note(`${path}: ${n}`);
  }
  if (wrapped) {
    ctx.ensureTemplate("http/fetch-handler.ts", "lib/http/fetch-handler.ts");
    ctx.note(`${wrapped} handler(s) wrapped in fetchHandler`);
  }
}

function isRouteFile(ctx: CodemodContext, path: string): boolean {
  if (ctx.state) return path.startsWith(`${ctx.apiDir}/`) || path.startsWith(`${ctx.state.srcDir}/routes/`);
  const appDir = ctx.appDir();
  return Boolean(appDir && path.startsWith(`${appDir}/`));
}

export function transformRouteHandler(ctx: CodemodContext, path: string) {
  const notes: string[] = [];
  const text = ctx.read(path);
  const sf = ctx.parse(path);
  const editor = new Editor(text);
  let wrapped = 0;
  const handlerImport = ctx.moduleImport("lib/http/fetch-handler.ts");

  for (const exp of exportsOf(sf)) {
    // segment config (X5)
    if (SEGMENT_CONFIG.includes(exp.name) && ts.isVariableDeclaration(exp.node)) {
      const stmt = exp.node.parent.parent as ts.VariableStatement;
      if (stmt.declarationList.declarations.length === 1) {
        editor.removeStatement(sf, stmt);
        notes.push(`dropped route segment config \`${exp.name}\``);
      }
      continue;
    }
    if (!(HTTP_METHODS as readonly string[]).includes(exp.name)) continue;
    const node = exp.node;
    if (ts.isFunctionDeclaration(node) && node.body) {
      // export async function GET(req: NextRequest, ctx) { ... }
      const params = node.parameters.map((p, i) => paramText(sf, p, i)).join(", ");
      const ret = node.type ? `: ${node.type.getText(sf)}` : "";
      editor.replace(node.getStart(sf), node.body.getStart(sf), `export const ${exp.name} = fetchHandler(async (${params})${ret} => `);
      editor.replace(node.body.getEnd(), node.body.getEnd(), ");");
      wrapped++;
    } else if (ts.isVariableDeclaration(node) && node.initializer) {
      const init = node.initializer;
      if (ts.isCallExpression(init) && ts.isIdentifier(init.expression) && init.expression.text === "fetchHandler") continue;
      if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) {
        editor.insert(init.getStart(sf), "fetchHandler(");
        editor.insert(init.getEnd(), ")");
        // a typed NextRequest parameter
        init.parameters.forEach((p, i) => {
          if (p.type && /NextRequest/.test(p.type.getText(sf))) editor.replaceNode(sf, p.type, "Request");
          else if (!p.type && i === 0 && ts.isIdentifier(p.name)) editor.insert(p.name.getEnd(), ": Request");
        });
        wrapped++;
      } else {
        notes.push(`${exp.name} is built by \`${init.getText(sf).slice(0, 40)}...\`: wrap it in fetchHandler(...) by hand if it is a (Request) => Response`);
      }
    } else if (exp.kind === "reexport") {
      notes.push(`${exp.name} is re-exported from another module: wrap it there or write \`export const ${exp.name} = fetchHandler(...)\``);
    }
  }

  // NextResponse / NextRequest / nextUrl / redirects
  const nextServer = imports(sf).find((i) => i.specifier === "next/server");
  const localName = (name: string) => nextServer?.named.find((n) => n.name === name)?.alias;
  const nr = localName("NextResponse");
  const nq = localName("NextRequest");
  walk(sf, (node) => {
    if (nr && ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression) && node.expression.expression.text === nr) {
      const method = node.expression.name.text;
      if (method === "json") editor.replaceNode(sf, node.expression.expression, "Response");
      else if (method === "redirect") {
        const target = node.arguments[0];
        const init = node.arguments[1];
        const status = init ? (ts.isNumericLiteral(init) ? init.text : `(${init.getText(sf)}).status ?? 307`) : "307";
        const relative = target && relativeLocation(sf, target);
        if (relative) {
          editor.replaceNode(sf, node, `new Response(null, { headers: { location: ${relative} }, status: ${status} })`);
        } else if (target) {
          editor.replaceNode(sf, node, `Response.redirect(${target.getText(sf)}, ${status})`);
        }
      } else if (method === "next" || method === "rewrite") {
        notes.push(`NextResponse.${method}() at line ${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}: middleware-only, port by hand`);
      }
    }
    if (nr && ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === nr) {
      editor.replaceNode(sf, node.expression, "Response");
    }
    if (nq && ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && node.typeName.text === nq) {
      editor.replaceNode(sf, node, "Request");
    }
    if (ts.isPropertyAccessExpression(node) && node.name.text === "nextUrl" && ts.isIdentifier(node.expression)) {
      editor.replaceNode(sf, node, `new URL(${node.expression.text}.url)`);
    }
    if (ts.isPropertyAccessExpression(node) && node.name.text === "cookies" && ts.isIdentifier(node.expression) && ts.isPropertyAccessExpression(node.parent) && ["get", "getAll", "has"].includes(node.parent.name.text)) {
      notes.push(`${node.expression.text}.cookies at line ${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}: NextRequest cookies; parse the cookie header or use the session`);
    }
  });

  // param types inside function declarations were rewritten in paramText; the
  // walk above may also have rewritten them: drop duplicates by preferring the
  // header replacement (edits inside a replaced range are removed).
  const headerEdits = editor.edits.filter((e) => e.text.includes("fetchHandler(async ("));
  for (let i = editor.edits.length - 1; i >= 0; i--) {
    const e = editor.edits[i] as { start: number; end: number; text: string };
    if (headerEdits.some((h) => h !== e && e.start >= h.start && e.end <= h.end && !(e.start === h.start && e.end === h.end))) editor.edits.splice(i, 1);
  }

  if (!editor.changed) return { wrapped, notes };
  let out = editor.apply();
  // imports: drop what is no longer used from next/server, add fetchHandler
  out = fixImports(ctx, path, out, wrapped > 0 ? handlerImport : null);
  ctx.write(path, out);
  return { wrapped, notes };
}

function paramText(sf: ts.SourceFile, p: ts.ParameterDeclaration, index: number): string {
  const name = p.name.getText(sf);
  const rest = p.dotDotDotToken ? "..." : "";
  const optional = p.questionToken ? "?" : "";
  let type = p.type ? p.type.getText(sf) : "";
  if (index === 0) type = !type || /NextRequest/.test(type) ? "Request" : type;
  const init = p.initializer ? ` = ${p.initializer.getText(sf)}` : "";
  return `${rest}${name}${optional}${type ? `: ${type}` : ""}${init}`;
}

/** `new URL("/x", request.url)` or a template of it → the path expression, else null. */
function relativeLocation(sf: ts.SourceFile, node: ts.Expression): string | null {
  if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "URL" && node.arguments?.length === 2) {
    const first = node.arguments[0] as ts.Expression;
    const second = node.arguments[1] as ts.Expression;
    const isRequestUrl = /\.url$|\.nextUrl$/.test(second.getText(sf));
    const isPath = (ts.isStringLiteral(first) && first.text.startsWith("/")) || (ts.isTemplateExpression(first) || ts.isNoSubstitutionTemplateLiteral(first));
    if (isRequestUrl && isPath) return first.getText(sf);
  }
  return null;
}

function fixImports(ctx: CodemodContext, path: string, text: string, addFetchHandler: string | null): string {
  let sf = ctx.parse(path);
  // parse the new text
  sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const editor = new Editor(text);
  const nextServer = imports(sf).find((i) => i.specifier === "next/server" && ts.isImportDeclaration(i.node));
  if (nextServer) {
    const used = (name: string) => {
      let found = false;
      walk(sf, (n) => {
        if (!found && ts.isIdentifier(n) && n.text === name && !(ts.isImportSpecifier(n.parent) || ts.isImportClause(n.parent))) found = true;
      });
      return found;
    };
    const keep = nextServer.named.filter((n) => used(n.alias));
    if (keep.length === 0) editor.removeStatement(sf, nextServer.node);
    else if (keep.length !== nextServer.named.length) {
      const decl = nextServer.node as ts.ImportDeclaration;
      const bindings = decl.importClause?.namedBindings as ts.NamedImports;
      editor.replaceNode(sf, bindings, `{ ${keep.map((n) => `${n.typeOnly ? "type " : ""}${n.name === n.alias ? n.name : `${n.name} as ${n.alias}`}`).join(", ")} }`);
    }
  }
  if (addFetchHandler && !imports(sf).some((i) => i.named.some((n) => n.alias === "fetchHandler"))) {
    const q = quoteOf(sf);
    insertImportLine(editor, sf, `import { fetchHandler } from ${q}${addFetchHandler}${q}${semiOf(sf)}\n`);
  }
  return editor.changed ? editor.apply() : text;
}

