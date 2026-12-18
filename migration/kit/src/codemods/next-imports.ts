// next-imports (M12, M13, M15): next/navigation, next/link, next/image and
// the request helpers of @vercel/functions become
// small compat modules with the same API; next/form becomes a plain <form>
// (React 19 form actions). The compat modules are written from the templates
// when first needed.
import { imports, ts, walk } from "../core/ast";
import { Editor } from "../core/edits";
import { NAVIGATION_SHIM } from "../inventory/scan";
import type { CodemodContext } from "./context";

const COMPAT: Record<string, { template: string; rel: string }> = {
  "next/navigation": { template: "compat/navigation.ts", rel: "lib/compat/navigation.ts" },
  "next/link": { template: "compat/link.tsx", rel: "lib/compat/link.tsx" },
  "next/image": { template: "compat/image.tsx", rel: "lib/compat/image.tsx" },
};

export function nextImports(ctx: CodemodContext) {
  const counts: Record<string, number> = {};
  for (const path of ctx.sourceFiles()) {
    const sf = ctx.parse(path);
    const editor = new Editor(ctx.read(path));
    for (const imp of imports(sf)) {
      if (!ts.isImportDeclaration(imp.node)) continue;
      const literal = imp.node.moduleSpecifier as ts.StringLiteral;
      const quote = literal.getText(sf)[0] as string;
      const compat = COMPAT[imp.specifier];
      if (compat) {
        if (imp.specifier === "next/navigation") {
          const unsupported = imp.named.filter((n) => !NAVIGATION_SHIM.has(n.name) && !n.typeOnly);
          if (unsupported.length) {
            ctx.note(`${path}: next/navigation ${unsupported.map((n) => n.name).join(", ")} not in the compat module: extend it, import left as is`);
            continue;
          }
        }
        editor.replaceNode(sf, literal, `${quote}${ctx.moduleImport(compat.rel)}${quote}`);
        ctx.ensureTemplate(compat.template, compat.rel);
        counts[imp.specifier] = (counts[imp.specifier] ?? 0) + 1;
      } else if (imp.specifier === "next/form" && imp.defaultName) {
        const name = imp.defaultName;
        editor.removeStatement(sf, imp.node);
        walk(sf, (node) => {
          if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxClosingElement(node)) && ts.isIdentifier(node.tagName) && node.tagName.text === name) {
            editor.replaceNode(sf, node.tagName, "form");
          }
        });
        counts[imp.specifier] = (counts[imp.specifier] ?? 0) + 1;
      } else if (imp.specifier === "@vercel/functions") {
        // M15: the request reads of @vercel/functions are header reads
        const supported = new Set(["geolocation", "ipAddress", "Geo"]);
        const other = imp.named.filter((n) => !supported.has(n.name));
        if (other.length) {
          ctx.note(`${path}: @vercel/functions ${other.map((n) => n.name).join(", ")}: no equivalent (waitUntil: a long-running server keeps the promise), port by hand`);
          continue;
        }
        editor.replaceNode(sf, literal, `${quote}${ctx.moduleImport("lib/http/request.ts")}${quote}`);
        ctx.ensureTemplate("http/request.ts", "lib/http/request.ts");
        counts[imp.specifier] = (counts[imp.specifier] ?? 0) + 1;
      } else if (imp.specifier === "next/script") {
        ctx.note(`${path}: next/script: load the script in a useEffect (strategy lazyOnload/afterInteractive) or a <script> in the layout (M15)`);
      } else if (imp.specifier === "next/dynamic") {
        ctx.note(`${path}: next/dynamic: React.lazy + <Suspense>; ssr: false → mount after hydration (X6)`);
      }
    }
    if (editor.changed) ctx.write(path, editor.apply());
  }
  for (const [spec, n] of Object.entries(counts)) ctx.note(`${spec}: ${n} file(s)`);
}
