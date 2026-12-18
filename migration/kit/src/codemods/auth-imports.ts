// auth-imports (M5 call sites, M6): every importer of the module that calls
// `NextAuth(...)` imports `lib/auth/server` instead; `next-auth/react` becomes
// `lib/auth/client` and next-auth's types `lib/auth/types`. The auth modules
// and their two routes are written from the templates; porting `authorize()`
// and the sign-in flows stays a guided step (the skill's auth.md).
import { imports, ts, walk } from "../core/ast";
import { Editor } from "../core/edits";
import type { CodemodContext } from "./context";

const SERVER_NAMES = new Set(["auth", "signOut", "Session", "User", "SessionUser"]);

export function authImports(ctx: CodemodContext) {
  const files = ctx.sourceFiles();
  const authModules = files.filter((f) => {
    let found = false;
    walk(ctx.parse(f), (n) => {
      if (!found && ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "NextAuth") found = true;
    });
    return found;
  });
  const serverRel = "lib/auth/server.ts";
  let rewritten = 0;
  let touched = false;
  for (const path of files) {
    if (authModules.includes(path)) continue;
    const sf = ctx.parse(path);
    const editor = new Editor(ctx.read(path));
    for (const imp of imports(sf)) {
      if (!ts.isImportDeclaration(imp.node)) continue;
      const literal = imp.node.moduleSpecifier as ts.StringLiteral;
      const q = literal.getText(sf)[0] as string;
      const target = ctx.repo.resolveImport(path, imp.specifier);
      if (target && authModules.includes(target)) {
        const typesOnly = imp.typeOnly || (imp.named.length > 0 && imp.named.every((n) => n.typeOnly));
        editor.replaceNode(sf, literal, `${q}${ctx.moduleImport(typesOnly ? "lib/auth/types.ts" : serverRel)}${q}`);
        if (typesOnly) {
          const missing = imp.named.filter((n) => !["Session", "User", "SessionUser", "DefaultSession"].includes(n.name));
          if (missing.length) ctx.note(`${path}: types ${missing.map((n) => n.name).join(", ")} of the NextAuth module: add them to lib/auth/types.ts`);
          rewritten++;
          touched = true;
          continue;
        }
        const appTypes = imp.named.filter((n) => n.typeOnly && !SERVER_NAMES.has(n.name));
        if (appTypes.length) ctx.note(`${path}: types ${appTypes.map((n) => n.name).join(", ")} of the NextAuth module: add them to lib/auth/types.ts and import them from there`);
        const others = imp.named.filter((n) => !SERVER_NAMES.has(n.name) && !n.typeOnly && !imp.typeOnly);
        if (others.length) ctx.note(`${path}: imports ${others.map((n) => n.name).join(", ")} of the NextAuth module: port by hand (signIn → signInAs / authorizeCredentials; handlers → the auth routes)`);
        rewritten++;
        touched = true;
      } else if (imp.specifier === "next-auth/react") {
        editor.replaceNode(sf, literal, `${q}${ctx.moduleImport("lib/auth/client.tsx")}${q}`);
        const others = imp.named.filter((n) => !["SessionProvider", "useSession", "signOut"].includes(n.name));
        if (others.length) ctx.note(`${path}: next-auth/react ${others.map((n) => n.name).join(", ")} not in lib/auth/client: extend it`);
        rewritten++;
        touched = true;
      } else if (imp.specifier === "next-auth" && (imp.typeOnly || imp.named.every((n) => n.typeOnly)) && imp.named.length) {
        editor.replaceNode(sf, literal, `${q}${ctx.moduleImport("lib/auth/types.ts")}${q}`);
        rewritten++;
        touched = true;
      }
    }
    if (editor.changed) ctx.write(path, editor.apply());
  }
  if (touched || authModules.length) {
    ctx.ensureTemplate("auth/types.ts", "lib/auth/types.ts");
    ctx.ensureTemplate("auth/server.ts", "lib/auth/server.ts");
    ctx.ensureTemplate("auth/client.tsx", "lib/auth/client.tsx");
    ctx.ensureTemplate("auth/session-secret.ts", "server/session-secret.ts");
    const apiRoot = ctx.apiDir;
    ctx.ensureTemplateAt("auth/session-endpoint.ts", `${apiRoot}/auth/session/get.ts`);
    ctx.ensureTemplateAt("auth/signout-endpoint.ts", `${apiRoot}/auth/signout/post.ts`);
    const confPath = ctx.state ? `${ctx.state.projectDir}/conf/.env.yaml` : "conf/.env.yaml";
    if (!ctx.exists(confPath)) ctx.ensureTemplateAt("auth/env.yaml", confPath);
    else ctx.note(`${confPath} exists: add the session block of templates/auth/env.yaml to it`);
    const main = ctx.modulePath("main.ts");
    if (ctx.exists(main) && !ctx.read(main).includes("session-secret")) {
      ctx.write(main, `import "./server/session-secret";\n${ctx.read(main)}`);
    }
    ctx.note(`${rewritten} import(s) rewritten; NextAuth module(s): ${authModules.join(", ") || "none"} (delete once ported)`);
  }
}
