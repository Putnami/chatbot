// generate: the per-app modules phase A wrote once, from the templates.
// - session-gate (M7): an http() middleware whose path test is the
//   middleware's `config.matcher`; the middleware's body is copied in as a
//   comment to port (guided).
// - migrations (M17): a plugin running the database migrations the build
//   script ran, before the server listens.
// Both register themselves in src/main.ts when it is the kit's.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { literalValue, parse, property, processEnvReads, ts } from "../core/ast";
import { unifiedDiff } from "../core/edits";
import { Repo } from "../core/repo";
import { projectPaths, readState } from "../core/state";
import { readTemplate } from "../templates";

export type GenerateResult = { text: string; files: Record<string, string> };

export function generate(what: string, root: string, opts: { dryRun?: boolean } = {}): GenerateResult {
  const repo = new Repo(root);
  const state = readState(root);
  if (state) repo.aliasOverride = state.newAliases;
  const paths = projectPaths(root, state, repo.aliases());
  const files: Record<string, string> = {};
  const notes: string[] = [];
  const mod = (rel: string) => (paths.srcDir ? `${paths.srcDir}/${rel}` : rel);
  const tmpl = (name: string) => readTemplate(name).replace(/@\/(lib|server)\//g, `${paths.importPrefix}$1/`);
  const mainPath = mod("main.ts");
  const read = (p: string) => files[p] ?? (existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : null);

  switch (what) {
    case "session-gate": {
      const candidates = [mod("middleware.ts"), mod("proxy.ts"), "middleware.ts", "proxy.ts", "src/middleware.ts", "src/proxy.ts"];
      const source = candidates.find((c) => existsSync(join(root, c)));
      if (!source) return { text: "generate session-gate: no middleware.ts or proxy.ts found", files };
      const text = repo.read(source);
      const sf = parse(source, text);
      const { matchers, conditions } = readMatcher(sf);
      const fn = middlewareFunction(sf);
      const body = fn?.body ? fn.body.getText(sf) : "";
      const regexes = matchers.map(matcherToRegExp);
      const out = tmpl("server/session-gate.ts")
        .replace("{{source}}", source)
        .replace("{{matcherJson}}", JSON.stringify(matchers))
        .replace("{{matchers}}", regexes.length ? regexes.map((r) => `  ${r},`).join("\n") : "  /^\\/.*$/, // no matcher: every request")
        .replace("{{body}}", body.split("\n").map((l) => `  // ${l}`.trimEnd()).join("\n"));
      files[mod("server/session-gate.ts")] = out;
      if (conditions) notes.push(`matcher has/missing conditions (${conditions}): test them in the gate`);
      patchMain(read(mainPath), mainPath, files, "sessionGate", "./server/session-gate", (t) => t.replace(".use(http())", ".use(http().use(sessionGate))"));
      notes.push(`${source}: port its body (copied as a comment) into the gate, then delete it`);
      break;
    }
    case "migrations": {
      const pkg = state ? repo.packageJson(`${state.projectDir}/package.json`) : repo.packageJson();
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      const rootScripts: Record<string, string> = { ...repo.packageJson().scripts };
      // the migrate script the old build ran: from the oracle's scripts or a migrate.ts file
      const migrateFile = repo.files().find((f) => /(^|\/)migrate\.(t|j)s$/.test(f) && (!state || f.startsWith(state.projectDir)));
      if (!deps["drizzle-orm"]) {
        notes.push("no drizzle-orm: write the migrate() hook of templates/server/migrations.ts with your tool (prisma migrate deploy, knex migrate.latest...)");
        break;
      }
      let folder = "drizzle";
      let envName = "DATABASE_URL";
      if (migrateFile) {
        const sf = parse(migrateFile, repo.read(migrateFile));
        const m = repo.read(migrateFile).match(/migrationsFolder:\s*["'`]([^"'`]+)["'`]/);
        if (m) folder = (m[1] as string).replace(/^\.\//, "");
        const env = processEnvReads(sf).find((r) => /URL|DATABASE|POSTGRES/i.test(r.name));
        if (env) envName = env.name;
      }
      if (!deps.postgres) notes.push("the template uses postgres-js: switch the driver if the app uses another");
      files[mod("server/migrations.ts")] = tmpl("server/migrations.ts").replace("{{migrationsFolder}}", folder).replace("{{databaseUrlEnv}}", envName);
      patchMain(read(mainPath), mainPath, files, "databaseMigrations", "./server/migrations", (t) => t.replace(/(\.use\(http\([^\n]*\)\))/, "$1\n    .use(databaseMigrations())"));
      notes.push(`migrations from ${folder} on ${envName}${migrateFile ? ` (read from ${migrateFile})` : ""}; build scripts that ran them: ${Object.entries(rootScripts).filter(([, c]) => /migrat/.test(c)).map(([n]) => n).join(", ") || "none found"}`);
      break;
    }
    default:
      return { text: `generate: unknown target ${what} (session-gate, migrations)`, files };
  }

  const lines: string[] = [`generate ${what}:`];
  for (const [path, text] of Object.entries(files)) {
    const before = existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : "";
    if (opts.dryRun) lines.push(unifiedDiff(path, before, text));
    else {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
      lines.push(`  wrote ${path}`);
    }
  }
  for (const n of notes) lines.push(`  - ${n}`);
  return { text: lines.join("\n"), files };
}

function patchMain(text: string | null, path: string, files: Record<string, string>, name: string, from: string, patch: (t: string) => string) {
  if (!text || text.includes(name)) return;
  let out = patch(text);
  if (out === text) return;
  const importLine = `import { ${name} } from "${from}";\n`;
  const lastImport = [...out.matchAll(/^import [^\n]*\n/gm)].pop();
  out = lastImport && lastImport.index !== undefined ? out.slice(0, lastImport.index + lastImport[0].length) + importLine + out.slice(lastImport.index + lastImport[0].length) : importLine + out;
  files[path] = out;
}

/** `config.matcher` of a middleware: strings, or objects with `source`. */
export function readMatcher(sf: ts.SourceFile): { matchers: string[]; conditions: string } {
  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (!ts.isIdentifier(decl.name) || decl.name.text !== "config" || !decl.initializer || !ts.isObjectLiteralExpression(decl.initializer)) continue;
      const value = literalValue(property(decl.initializer, "matcher")?.initializer);
      const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
      const matchers: string[] = [];
      const conditions: string[] = [];
      for (const m of list) {
        if (typeof m === "string") matchers.push(m);
        else if (m && typeof m === "object" && typeof (m as { source?: unknown }).source === "string") {
          matchers.push((m as { source: string }).source);
          if ((m as { has?: unknown }).has || (m as { missing?: unknown }).missing) conditions.push((m as { source: string }).source);
        }
      }
      return { matchers, conditions: conditions.join(", ") };
    }
  }
  return { matchers: [], conditions: "" };
}

/**
 * A Next.js matcher (path-to-regexp syntax) as a RegExp literal:
 * `/chat/:id` → one segment, `/api/:path*` → `/api` and below, `:p+` → one or
 * more segments, `:p?` → optional, `(...)` groups kept as regular expressions.
 */
export function matcherToRegExp(matcher: string): string {
  let out = "";
  let i = 0;
  while (i < matcher.length) {
    const c = matcher[i] as string;
    if (c === "/" && matcher[i + 1] === ":") {
      const m = matcher.slice(i + 2).match(/^(\w+)(\([^)]*\))?([*+?])?/);
      if (m) {
        const pattern = m[2] ? m[2].slice(1, -1) : "[^/]+";
        const mod = m[3];
        if (mod === "*") out += `(?:/${pattern})*`;
        else if (mod === "+") out += `(?:/${pattern})+`;
        else if (mod === "?") out += `(?:/${pattern})?`;
        else out += `/${pattern}`;
        i += 2 + m[0].length;
        continue;
      }
    }
    if (c === "(") {
      // a regular expression group: copy up to the matching parenthesis
      let depth = 0;
      let j = i;
      for (; j < matcher.length; j++) {
        if (matcher[j] === "\\") {
          j++;
          continue;
        }
        if (matcher[j] === "(") depth++;
        if (matcher[j] === ")") {
          depth--;
          if (depth === 0) break;
        }
      }
      out += matcher.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    out += /[.+?^${}|[\]\\]/.test(c) ? `\\${c}` : c;
    i++;
  }
  return `/^${out.replace(/\//g, "\\/")}\\/?$/`;
}

function middlewareFunction(sf: ts.SourceFile): ts.FunctionLikeDeclaration | undefined {
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name && /^(middleware|proxy|default)$/.test(stmt.name.text)) return stmt;
    if (ts.isFunctionDeclaration(stmt) && ts.getModifiers(stmt)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) return stmt;
    if (ts.isVariableStatement(stmt)) {
      for (const d of stmt.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && /^(middleware|proxy)$/.test(d.name.text) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) return d.initializer;
      }
    }
  }
  return undefined;
}

