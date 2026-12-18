// layout (M2, M20): moves a Next.js app into a project of a Putnami workspace.
//
// Rules, from phase A:
// - route handlers and the files of their folders go to `src/api/`, mounted
//   under `/api` (the URL loses the /api segment and the route groups);
//   handlers outside /api go to `src/routes/`, a second scan root;
// - the rest of the app directory goes to `src/app/`, route groups kept;
// - every top-level directory or root file the app imports goes to `src/`;
//   what the app does not import (tests, scripts) stays at the root;
// - `public/` and the project's tool configs go to the project folder;
// - the root manifest becomes the workspace root: it keeps the dependencies
//   of what stays at the root, the overrides and the lint tooling; the rest
//   goes to the project manifest, with the Putnami packages;
// - the project tsconfig extends the workspace's and re-roots the aliases.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { ModuleGraph } from "../core/graph";
import { parseJsonc, Repo, type PackageJson } from "../core/repo";
import { classifyAppFile } from "../core/routes";
import { type KitState, writeState } from "../core/state";
import { imports } from "../core/ast";
import { renderTemplate } from "../templates";

export type LayoutOptions = { project: string; appsDir: string; dryRun?: boolean; dropNextFiles?: boolean };

const PROJECT_CONFIGS = [/^drizzle\.config\.(t|j|mj|cj)s$/, /^components\.json$/, /^prisma\.config\.(t|j)s$/, /^sentry\.(client|server|edge)\.config\.(t|j)s$/, /^tailwind\.config\.(t|j|mj|cj)s$/];
const PROJECT_CONFIG_DIRS = ["prisma", "drizzle"];
const ROOT_TOOLING = [/^@biomejs\//, /^ultracite$/, /^@playwright\//, /^playwright$/, /^typescript$/, /^@types\/node$/, /^eslint/, /^@eslint\//, /^prettier/, /^@types\/bun$/];
const DROPPED_TOOLING = [/^husky$/, /^lint-staged$/];
export const NEXT_FILES = [/^next\.config\.(t|j|mj|cj)s$/, /^next-env\.d\.ts$/, /^vercel\.json$/, /^vercel-template\.json$/, /^\.husky\//];

export type LayoutResult = { state: KitState; moves: [string, string][]; written: string[]; removed: string[]; text: string };

export function planMoves(repo: Repo, project: string, appsDir: string) {
  const appDir = repo.appDir();
  if (!appDir) throw new Error("no app/ or src/app/ directory: not an App Router app");
  const projectDir = `${appsDir}/${project}`;
  const srcDir = `${projectDir}/src`;
  const files = repo.files();
  const appFiles = files.filter((f) => f.startsWith(`${appDir}/`)).map((f) => classifyAppFile(appDir, f));

  // folders that hold a route handler and no page: their subtree is API code
  const routeFolders = appFiles.filter((f) => f.convention === "route").map((f) => posix.dirname(f.path));
  const pageFolders = new Set(appFiles.filter((f) => f.convention === "page" || f.convention === "layout").map((f) => posix.dirname(f.path)));
  // src/api is mounted under /api; handlers outside /api go to src/routes,
  // a second scan root mounted at the URL root
  const apiPrefix = "/api";
  const outsideApi = appFiles.some((f) => f.convention === "route" && !(f.url === "/api" || f.url.startsWith("/api/")));

  const apiRootOf = (path: string): string | null => {
    // the nearest route folder above the file, with no page in between
    let dir = posix.dirname(path);
    while (dir.startsWith(appDir)) {
      if (routeFolders.includes(dir)) return dir;
      if (pageFolders.has(dir)) return null;
      dir = posix.dirname(dir);
    }
    return null;
  };
  const urlParts = (dir: string) => {
    const inner = dir === appDir ? "" : dir.slice(appDir.length + 1);
    return inner.split("/").filter((s) => s && !/^\(.+\)$/.test(s) && !s.startsWith("@"));
  };
  const urlDir = (dir: string) => urlParts(dir).join("/");
  /** app dir folder of a route handler → its folder under src/api (without /api) or src/routes. */
  const handlerDir = (dir: string) => {
    const parts = urlParts(dir);
    return parts[0] === "api" ? posix.join(srcDir, "api", ...parts.slice(1)) : posix.join(srcDir, "routes", ...parts);
  };

  const moves = new Map<string, string>();
  for (const af of appFiles) {
    const routeRoot = apiRootOf(af.path) ?? (af.convention === "route" ? posix.dirname(af.path) : null);
    if (routeRoot) {
      // everything from the URL folder down keeps its relative place
      const rel = af.path.slice(appDir.length + 1);
      const parts = rel.split("/");
      const file = parts.pop() as string;
      moves.set(af.path, posix.join(handlerDir(parts.length ? `${appDir}/${parts.join("/")}` : appDir), file));
    } else if (af.convention === "metadata" && !/\.(m|c)?(t|j)sx?$/.test(af.path)) {
      // M9: opengraph-image.png, favicon.ico... are served as public files
      const file = af.path.slice(af.path.lastIndexOf("/") + 1);
      moves.set(af.path, posix.join(projectDir, "public", urlDir(posix.dirname(af.path)), file));
    } else {
      moves.set(af.path, posix.join(srcDir, "app", af.path.slice(appDir.length + 1)));
    }
  }

  const srcRoot = repo.srcRoot();
  if (srcRoot) {
    for (const f of files) {
      if (f.startsWith(`${srcRoot}/`) && !moves.has(f)) moves.set(f, posix.join(srcDir, f.slice(srcRoot.length + 1)));
    }
  } else {
    // top-level directories and root files reached from the app's modules
    const graph = new ModuleGraph(repo);
    const roots = [
      ...appFiles.map((f) => f.path),
      ...files.filter((f) => /^(middleware|proxy|instrumentation(-client)?)\.(t|j)sx?$/.test(f)),
    ];
    const seen = new Set<string>();
    const stack = [...roots];
    while (stack.length) {
      const p = stack.pop() as string;
      if (seen.has(p)) continue;
      seen.add(p);
      stack.push(...(graph.get(p)?.deps ?? []));
    }
    const topDirs = new Set<string>();
    const rootFiles = new Set<string>();
    for (const p of seen) {
      if (p.startsWith(`${appDir}/`)) continue;
      const first = p.split("/")[0] as string;
      if (p.includes("/")) topDirs.add(first);
      else rootFiles.add(p);
    }
    // tool configs and tests are not app code even when they import it
    for (const dir of ["tests", "test", "e2e", "__tests__", "playwright", "cypress", "scripts", "migration", "docs", "public"]) topDirs.delete(dir);
    for (const f of [...rootFiles]) if (/\.config\.(t|j|mj|cj)s$/.test(f)) rootFiles.delete(f);
    for (const f of files) {
      const first = f.split("/")[0] as string;
      if ((f.includes("/") && topDirs.has(first)) || rootFiles.has(f)) moves.set(f, posix.join(srcDir, f));
    }
  }
  for (const f of files) {
    if (f.startsWith("public/")) moves.set(f, posix.join(projectDir, f));
    const first = f.split("/")[0] as string;
    if (!f.includes("/") && PROJECT_CONFIGS.some((re) => re.test(f))) moves.set(f, posix.join(projectDir, f));
    if (f.includes("/") && PROJECT_CONFIG_DIRS.includes(first) && !moves.has(f)) moves.set(f, posix.join(projectDir, f));
  }
  return { moves, projectDir, srcDir, apiPrefix, appDir, outsideApi };
}

function packageOf(specifier: string): string | null {
  if (specifier.startsWith(".") || specifier.startsWith("/") || specifier.startsWith("node:") || specifier.startsWith("bun:")) return null;
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? `${parts[0]}/${parts[1]}` : (parts[0] as string);
}

/** JSON as Biome formats it: an array of primitives on one line when it fits in 80 columns. */
export function formatJson(value: unknown): string {
  const render = (v: unknown, indent: string, prefixLength: number): string => {
    if (Array.isArray(v)) {
      if (v.length === 0) return "[]";
      if (v.every((x) => x === null || typeof x !== "object")) {
        const inline = `[${v.map((x) => JSON.stringify(x)).join(", ")}]`;
        if (prefixLength + inline.length + 1 <= 80) return inline;
      }
      const inner = `${indent}  `;
      return `[\n${v.map((x) => inner + render(x, inner, inner.length)).join(",\n")}\n${indent}]`;
    }
    if (v && typeof v === "object") {
      const entries = Object.entries(v as Record<string, unknown>);
      if (entries.length === 0) return "{}";
      const inner = `${indent}  `;
      return `{\n${entries.map(([k, x]) => `${inner}${JSON.stringify(k)}: ${render(x, inner, inner.length + JSON.stringify(k).length + 2)}`).join(",\n")}\n${indent}}`;
    }
    return JSON.stringify(v);
  };
  return `${render(value, "", 0)}\n`;
}

export function layout(root: string, opts: LayoutOptions): LayoutResult {
  const repo = new Repo(root);
  const { moves, projectDir, srcDir, apiPrefix, outsideApi } = planMoves(repo, opts.project, opts.appsDir);
  const pkg = repo.packageJson();
  const written: string[] = [];
  const removed: string[] = [];
  const out: string[] = [];

  // ---------- manifests ----------
  const graph = new ModuleGraph(repo);
  const rootImports = new Set<string>();
  const projectImports = new Set<string>();
  for (const mod of graph.modules.values()) {
    // files the migration drops do not keep their packages at the root
    if (!moves.has(mod.path) && (NEXT_FILES.some((re) => re.test(mod.path)) || /^(postcss|tailwind)\.config\./.test(mod.path))) continue;
    const target = moves.has(mod.path) ? projectImports : rootImports;
    for (const imp of imports(mod.sf)) {
      const name = packageOf(imp.specifier);
      if (name) target.add(name);
    }
  }
  const scripts = pkg.scripts ?? {};
  const rootScripts: Record<string, string> = {};
  const projectScripts: Record<string, string> = { dev: "putnami-dev", build: "putnami-build", typecheck: "tsc --noEmit" };
  const droppedScripts: string[] = [];
  for (const [name, cmd] of Object.entries(scripts)) {
    if (/\bnext\b/.test(cmd) || /^(prepare|postinstall)$/.test(name) && /husky/.test(cmd)) droppedScripts.push(name);
    else if (/playwright|biome|ultracite|eslint|prettier|lint|format/.test(cmd)) rootScripts[name] = cmd;
    else if (!projectScripts[name]) projectScripts[name] = cmd;
  }
  const rootDeps: Record<string, string> = {};
  const projectDeps: Record<string, string> = {};
  const projectDevDeps: Record<string, string> = {};
  for (const [group, deps] of [["dependencies", pkg.dependencies ?? {}], ["devDependencies", pkg.devDependencies ?? {}], ["optionalDependencies", pkg.optionalDependencies ?? {}]] as const) {
    for (const [name, range] of Object.entries(deps)) {
      if (DROPPED_TOOLING.some((re) => re.test(name))) continue;
      const rootTool = ROOT_TOOLING.some((re) => re.test(name)) || Object.values(rootScripts).some((cmd) => cmd.includes(name));
      const usedAtRoot = rootImports.has(name) || [...rootImports].some((n) => n === name);
      if (rootTool || usedAtRoot) rootDeps[name] = range;
      if (!rootTool || projectImports.has(name)) {
        if (group === "dependencies") projectDeps[name] = range;
        else if (!rootTool) projectDevDeps[name] = range;
      }
    }
  }
  const tailwind = Boolean(projectDeps.tailwindcss || projectDevDeps.tailwindcss);
  // M2: Next.js ships the React 19 types; a project on React 19 needs them itself
  const reactMajor = Number((projectDeps.react ?? "").replace(/^[^\d]*/, "").split(".")[0]);
  const bumped: string[] = [];
  if (reactMajor >= 19) {
    for (const name of ["@types/react", "@types/react-dom"]) {
      const range = projectDevDeps[name] ?? projectDeps[name];
      const major = range ? Number(range.replace(/^[^\d]*/, "").split(".")[0]) : 19;
      if (range && major < 19) {
        projectDevDeps[name] = "^19.2.3";
        delete projectDeps[name];
        bumped.push(`${name} ${range} → ^19.2.3`);
      }
    }
  }
  const putnamiDeps = renderTemplate("workspace/project-dependencies.json", {}) ;
  const putnami = JSON.parse(putnamiDeps) as { dependencies: Record<string, string>; devDependencies: Record<string, string>; tailwindDevDependencies: Record<string, string>; catalog: Record<string, string>; packageManager: string };
  Object.assign(projectDeps, putnami.dependencies);
  for (const [k, v] of Object.entries(putnami.devDependencies)) projectDevDeps[k] ??= v;
  if (tailwind) for (const [k, v] of Object.entries(putnami.tailwindDevDependencies)) projectDevDeps[k] ??= v;
  const sortObj = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

  const projectPkg: PackageJson = {
    name: opts.project,
    version: pkg.version ?? "0.0.1",
    private: true,
    main: "src/main.ts",
    exports: { "./serve": "./src/serve.ts" },
    scripts: projectScripts,
    dependencies: sortObj(projectDeps),
    devDependencies: sortObj(projectDevDeps),
  };
  const rootPkg: PackageJson = {
    name: `${pkg.name ?? opts.project}-workspace`,
    private: true,
    workspaces: [`${opts.appsDir}/*`],
    scripts: rootScripts,
    devDependencies: sortObj(rootDeps),
    catalog: { ...(pkg.catalog as Record<string, string> | undefined), ...putnami.catalog },
    packageManager: pkg.packageManager?.startsWith("bun@") ? pkg.packageManager : putnami.packageManager,
    ...(pkg.overrides ? { overrides: pkg.overrides } : {}),
  };
  if (!Object.keys(rootScripts).length) delete rootPkg.scripts;

  // ---------- tsconfig ----------
  const oldAliases = repo.aliases();
  const appRootTarget = repo.srcRoot() ? `${repo.srcRoot()}/` : "";
  const newAliases = oldAliases.map((a) => {
    const t = a.target;
    let target: string;
    if (t === appRootTarget || t === "") target = `${srcDir}/`;
    else if (moves.has(t) || [...moves.keys()].some((k) => k.startsWith(t))) {
      const sample = [...moves.keys()].find((k) => k.startsWith(t)) as string;
      target = (moves.get(sample) as string).slice(0, (moves.get(sample) as string).length - (sample.length - t.length));
    } else target = t;
    return { prefix: a.prefix, target };
  });
  const oldTs = repo.exists("tsconfig.json") ? (parseJsonc(repo.read("tsconfig.json")) as { compilerOptions?: Record<string, unknown> }) : {};
  const projectTsconfig = {
    extends: "../../tsconfig.json".replace("../../", "../".repeat(projectDir.split("/").length)),
    compilerOptions: {
      rootDir: ".",
      paths: Object.fromEntries(newAliases.map((a) => [`${a.prefix}*`, [`./${posix.relative(projectDir, a.target) || "."}/*`.replace("/./", "/")]])),
      // F3: the workspace is stricter than Next.js apps are
      noPropertyAccessFromIndexSignature: false,
      noImplicitReturns: false,
      resolveJsonModule: true,
      declaration: false,
      ...(oldTs.compilerOptions?.allowJs ? { allowJs: true } : {}),
      lib: ["dom", "dom.iterable", "esnext"],
    },
    include: ["src/**/*.ts", "src/**/*.tsx", "test/**/*.ts", "test/**/*.tsx"],
  };
  const rootTsconfig = renderTemplate("workspace/tsconfig.json", {});

  // ---------- Biome (M20, F16) ----------
  const biomeFile = ["biome.json", "biome.jsonc"].find((f) => repo.exists(f));
  let biome: string | null = null;
  if (biomeFile) {
    const config = parseJsonc(repo.read(biomeFile)) as { files?: { includes?: string[]; ignore?: string[] }; css?: { parser?: Record<string, unknown> } };
    const reroot = (pattern: string) => {
      const neg = pattern.startsWith("!");
      const body = neg ? pattern.slice(1) : pattern;
      if (body.startsWith("*")) return pattern;
      const clean = body.replace(/^\.\//, "").replace(/\/$/, "");
      const exact = moves.get(clean);
      if (exact) return (neg ? "!" : "") + exact;
      const prefix = [...moves.keys()].find((k) => k.startsWith(`${clean}/`));
      if (prefix) {
        const target = moves.get(prefix) as string;
        return (neg ? "!" : "") + target.slice(0, target.length - (prefix.length - clean.length));
      }
      // a path that does not exist (any more) under a moved top-level directory
      const top = clean.split("/")[0] as string;
      const sample = [...moves.keys()].find((k) => k.startsWith(`${top}/`) && !k.startsWith(`${repo.appDir()}/`));
      if (sample && clean.includes("/")) {
        const target = moves.get(sample) as string;
        const base = target.slice(0, target.length - (sample.length - top.length));
        return (neg ? "!" : "") + base + clean.slice(top.length);
      }
      return pattern;
    };
    if (config.files?.includes) config.files.includes = [...config.files.includes.map(reroot), `!${projectDir}/schema`, `!${projectDir}/infra`, "!putnami.lock.json"];
    if (config.files?.ignore) config.files.ignore = [...config.files.ignore.map(reroot), `${projectDir}/schema`, `${projectDir}/infra`, "putnami.lock.json"];
    if (tailwind) config.css = { ...config.css, parser: { ...config.css?.parser, tailwindDirectives: true } };
    biome = formatJson(config);
  }

  // ---------- state ----------
  const importPrefix = newAliases.find((a) => a.target === `${srcDir}/`)?.prefix ?? "@/";
  if (!newAliases.some((a) => a.target === `${srcDir}/`)) {
    newAliases.push({ prefix: "@/", target: `${srcDir}/` });
    (projectTsconfig.compilerOptions.paths as Record<string, string[]>)["@/*"] = ["./src/*"];
  }
  const state: KitState = {
    project: opts.project,
    projectDir,
    srcDir,
    apiPrefix,
    moves: Object.fromEntries([...moves.entries()].filter(([a, b]) => a !== b)),
    oldAliases,
    newAliases,
    importPrefix,
  };

  // ---------- report ----------
  const moveList = [...moves.entries()].filter(([a, b]) => a !== b);
  out.push(`layout: ${moveList.length} files move into ${projectDir}/ (${opts.dryRun ? "dry run" : "done"})`);
  out.push(`  route handlers: under /api → src/api/ (api({ prefix: "/api" }))${outsideApi ? '; the others → src/routes/ (api({ scanFolder: "routes" }))' : ""}`);
  const summary = new Map<string, number>();
  for (const [from, to] of moveList) {
    const depth = to.startsWith(`${srcDir}/`) ? srcDir.split("/").length + 1 : projectDir.split("/").length + 1;
    const fromKey = from.split("/").slice(0, repo.srcRoot() && from.startsWith(`${repo.srcRoot()}/`) ? 2 : 1).join("/");
    const toKey = to.split("/").slice(0, depth).join("/");
    const key = from.includes("/") ? `${fromKey}${fromKey === from ? "" : "/"} → ${toKey}${toKey === to ? "" : "/"}` : `${from} → ${to}`;
    summary.set(key, (summary.get(key) ?? 0) + 1);
  }
  for (const [k, n] of summary) out.push(`  ${k} (${n} files)`);
  out.push(`  manifests: ${Object.keys(projectDeps).length} dependencies and ${Object.keys(projectDevDeps).length} dev dependencies in ${projectDir}/package.json, ${Object.keys(rootDeps).length} at the root`);
  if (bumped.length) out.push(`  React 19 types: ${bumped.join(", ")} (run the react-types codemod)`);
  if (droppedScripts.length) out.push(`  scripts dropped (they run Next.js or git hooks): ${droppedScripts.join(", ")}`);
  out.push(`  tsconfig: ${projectDir}/tsconfig.json paths ${JSON.stringify(projectTsconfig.compilerOptions.paths)}`);
  if (biome) out.push(`  biome: ${biomeFile} → biome.json, includes re-rooted`);

  if (opts.dryRun) {
    out.push("", "Moves:");
    for (const [from, to] of moveList) out.push(`  ${from} → ${to}`);
    return { state, moves: moveList, written, removed, text: out.join("\n") };
  }

  // ---------- apply ----------
  const isGit = existsSync(join(root, ".git"));
  for (const [from, to] of moveList) {
    mkdirSync(dirname(join(root, to)), { recursive: true });
    if (isGit) {
      try {
        execFileSync("git", ["mv", "-k", from, to], { cwd: root, stdio: "ignore" });
      } catch {
        // untracked file
      }
    }
    if (existsSync(join(root, from))) renameSync(join(root, from), join(root, to));
  }
  // folders the moves emptied
  const dirs = new Set(moveList.map(([from]) => posix.dirname(from)).filter((d) => d !== "."));
  for (const d of [...dirs].sort((a, b) => b.length - a.length)) {
    let cur = d;
    while (cur !== "." && existsSync(join(root, cur)) && readdirSync(join(root, cur)).length === 0) {
      rmdirSync(join(root, cur));
      cur = posix.dirname(cur);
    }
  }
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
    written.push(path);
  };
  write(`${projectDir}/package.json`, formatJson(projectPkg));
  write("package.json", formatJson(rootPkg));
  write(`${projectDir}/tsconfig.json`, formatJson(projectTsconfig));
  write("tsconfig.json", rootTsconfig);
  write(`${projectDir}/putnami.json`, renderTemplate("workspace/putnami.json", { project: opts.project }));
  if (!existsSync(join(root, `${srcDir}/main.ts`))) {
    const apiUse = `.use(api({ prefix: "${apiPrefix}" }))${outsideApi ? '\n    .use(api({ scanFolder: "routes" }))' : ""}`;
    write(`${srcDir}/main.ts`, renderTemplate("workspace/main.ts", { apiUse }));
  }
  if (!existsSync(join(root, `${srcDir}/serve.ts`))) write(`${srcDir}/serve.ts`, renderTemplate("workspace/serve.ts", {}));
  if (biome && biomeFile) {
    if (biomeFile !== "biome.json") {
      if (isGit) execFileSync("git", ["mv", "-k", biomeFile, "biome.json"], { cwd: root, stdio: "ignore" });
      if (existsSync(join(root, biomeFile))) renameSync(join(root, biomeFile), join(root, "biome.json"));
    }
    write("biome.json", biome);
  }
  const wsFile = join(root, "putnami.workspace.json");
  if (existsSync(wsFile)) {
    const ws = JSON.parse(readFileSync(wsFile, "utf8")) as { includes?: string[] };
    ws.includes = [...new Set([...(ws.includes ?? []), projectDir])];
    write("putnami.workspace.json", `${JSON.stringify(ws, null, 2)}\n`);
  } else {
    out.push("  putnami.workspace.json not found: run `putnami init --extension typescript` first, then add the project to its includes");
  }
  const gitignore = existsSync(join(root, ".gitignore")) ? readFileSync(join(root, ".gitignore"), "utf8") : "";
  if (!gitignore.includes(".putnami/")) write(".gitignore", `${gitignore.replace(/\n*$/, "\n")}\n# Putnami\n.putnami/\n.gen/\n`);
  if (opts.dropNextFiles) {
    for (const f of repo.files()) {
      const tailwindOnlyPostcss = /^postcss\.config\.(m|c)?js$/.test(f) && /tailwindcss/.test(repo.read(f)) && !/autoprefixer|postcss-[a-z]/.test(repo.read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""));
      const emptyPnpmWorkspace = f === "pnpm-workspace.yaml" && !/packages:\s*\n\s*-/.test(repo.read(f));
      if (NEXT_FILES.some((re) => re.test(f)) || tailwindOnlyPostcss || emptyPnpmWorkspace) {
        rmSync(join(root, f), { force: true });
        removed.push(f);
      }
    }
  }
  writeState(root, state);
  written.push(".next-to-putnami.json");
  out.push(`  wrote ${written.join(", ")}`);
  if (removed.length) out.push(`  removed ${removed.join(", ")}`);
  out.push("", "Next: run the codemods (they read .next-to-putnami.json), then `putnami install`.");
  return { state, moves: moveList, written, removed, text: out.join("\n") };
}
