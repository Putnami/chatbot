// The inventory: reads a Next.js repository and lists every construct of the
// catalog it finds, with its files, line counts and kind, plus what the kit
// does not know how to migrate. It changes nothing.
import {
  exportsOf,
  hasModifier,
  imports,
  lineOf,
  literalValue,
  processEnvReads,
  property,
  ts,
  walk,
} from "../core/ast";
import { ModuleGraph } from "../core/graph";
import { parseJsonc, Repo } from "../core/repo";
import { type AppFile, classifyAppFile, HTTP_METHODS, SEGMENT_CONFIG } from "../core/routes";
import { propsOnlyAwaited } from "../codemods/pages";
import { CATALOG, type Kind, UNKNOWN_MINUTES_PER_ITEM } from "./catalog";

export type Item = { file: string; lines?: number; line?: number; detail?: string };
export type Finding = {
  entry: string;
  construct: string;
  kind: Kind;
  items: Item[];
  note?: string;
};
export type Unknown = { construct: string; file?: string; line?: number; detail: string; hint?: string };

export type Plan = {
  tool: string;
  repository: string;
  app: {
    appDir: string | null;
    srcRoot: string;
    aliases: { prefix: string; target: string }[];
    packageManager: string | null;
    lockfile: string | null;
    routeHandlerPrefix: string | null;
  };
  findings: Finding[];
  nextImports: { module: string; files: number; names: string[]; entry: string | null }[];
  unknown: Unknown[];
  notes: string[];
  estimate: {
    basis: string;
    byKind: Record<string, number>;
    unknownMinutes: number;
    totalMinutes: number;
    byEntry: { entry: string; minutes: number }[];
  };
};

/** `next/*` modules the kit knows, with the entry that maps them. */
export const NEXT_MODULES: Record<string, string> = {
  next: "M9",
  "next/navigation": "M12",
  "next/link": "M13",
  "next/image": "M13",
  "next/form": "M13",
  "next/server": "M3",
  "next/headers": "X3",
  "next/font/google": "M15",
  "next/font/local": "M15",
  "next/script": "M15",
  "next/dynamic": "X6",
};

/** Names of `next/navigation` the compat module provides. */
export const NAVIGATION_SHIM = new Set([
  "useRouter",
  "usePathname",
  "useSearchParams",
  "useParams",
  "redirect",
  "notFound",
  "permanentRedirect",
  "RedirectType",
]);

const AUTH_LIBRARIES: Record<string, string> = {
  "@clerk/nextjs": "Clerk",
  "better-auth": "Better Auth",
  lucia: "Lucia",
  "iron-session": "iron-session",
  "@supabase/auth-helpers-nextjs": "Supabase auth helpers",
  "@supabase/ssr": "Supabase SSR auth",
  "@kinde-oss/kinde-auth-nextjs": "Kinde",
  "@auth0/nextjs-auth0": "Auth0",
  "@workos-inc/authkit-nextjs": "WorkOS AuthKit",
  "firebase-admin": "Firebase Admin auth",
};

const KNOWN_NEXT_CONFIG_KEYS: Record<string, string> = {
  images: "M15: no optimizer; drop (see M13)",
  reactCompiler: "M15: no Babel step in Bun's build; drop",
  poweredByHeader: "M15: drop",
  devIndicators: "M15: drop",
  logging: "M15: drop",
  experimental: "M15: drop the flags; check each one for behavior the app relies on",
  cacheComponents: "M18: the Suspense shell; see layouts.md",
  env: "M14: build-time env inlining; see client-env",
  basePath: "M14: base path; dropped by client-env --drop-base-path, or kept with the router basename (untested)",
  assetPrefix: "M14: goes with basePath",
  typescript: "M20: drop",
  eslint: "M20: drop",
  transpilePackages: "M2: Bun transpiles packages; drop",
  serverExternalPackages: "M2: drop",
  output: "M2: `putnami build` makes the executable; drop",
  turbopack: "M2: drop",
  productionBrowserSourceMaps: "M2: drop",
  compress: "M2: drop",
  reactStrictMode: "M9: drop",
};

export function inventory(root: string): Plan {
  const repo = new Repo(root);
  const graph = new ModuleGraph(repo);
  const clientModules = graph.clientModules();
  const findings = new Map<string, Finding>();
  const unknown: Unknown[] = [];
  const notes: string[] = [];

  const add = (entry: string, construct: string, item: Item, kind?: Kind) => {
    const key = `${entry}::${construct}`;
    let f = findings.get(key);
    if (!f) {
      f = { entry, construct, kind: kind ?? (CATALOG[entry]?.kind as Kind), items: [] };
      findings.set(key, f);
    }
    f.items.push(item);
  };
  const lines = (file: string) => repo.lines(file);

  const appDir = repo.appDir();
  const srcRoot = repo.srcRoot();
  const deps = repo.dependencies();

  if (!appDir) {
    unknown.push({ construct: "no App Router directory", detail: "neither app/ nor src/app/ exists", hint: "the kit migrates App Router apps only" });
  }
  for (const pagesDir of ["pages", "src/pages"]) {
    const pageFiles = repo.files().filter((f) => f.startsWith(`${pagesDir}/`) && /\.(t|j)sx?$/.test(f));
    if (pageFiles.length) {
      unknown.push({
        construct: "Pages Router",
        file: pagesDir,
        detail: `${pageFiles.length} files under ${pagesDir}/ (getServerSideProps, _app, API routes of the Pages Router)`,
        hint: "not covered: migrate these by hand or move them to the App Router first",
      });
    }
  }

  // ---------- M2: layout ----------
  const topDirs = [...new Set(repo.sourceFiles().map((f) => f.split("/")[0]).filter((d) => d && !d.includes(".")))];
  add("M2", "repository layout", {
    file: ".",
    detail: `app dir ${appDir ?? "none"}; source roots: ${topDirs.join(", ")}`,
  });
  if (repo.exists("pnpm-workspace.yaml") || repo.packageJson().workspaces) {
    const ws = repo.exists("pnpm-workspace.yaml") ? "pnpm-workspace.yaml" : "package.json workspaces";
    const pnpmWs = repo.exists("pnpm-workspace.yaml") ? repo.read("pnpm-workspace.yaml") : "";
    const hasPackages = /packages:\s*\n\s*-/.test(pnpmWs) || Array.isArray(repo.packageJson().workspaces);
    if (hasPackages) {
      unknown.push({
        construct: "monorepo workspace",
        file: ws,
        detail: "the repository declares workspace packages besides the app",
        hint: "the layout command moves one app; each other package becomes its own Putnami project (not automated)",
      });
    }
  }

  // ---------- App Router files ----------
  const appFiles: AppFile[] = appDir
    ? repo.files().filter((f) => f.startsWith(`${appDir}/`)).map((f) => classifyAppFile(appDir, f))
    : [];

  const handlerUrls: string[] = [];
  for (const af of appFiles) {
    if (af.parallelSlots.length) {
      unknown.push({ construct: "parallel route", file: af.path, detail: `slot ${af.parallelSlots.join(", ")}`, hint: "no equivalent in @putnami/web; render the slots from the parent layout" });
    }
    if (af.intercepting) {
      unknown.push({ construct: "intercepting route", file: af.path, detail: "(.) / (..) segment", hint: "no equivalent; usually a modal over a route, rebuild with client state" });
    }
    if (af.convention === "other" || af.convention === "metadata") {
      if (af.convention === "metadata") {
        add("M9", `metadata file ${af.metadataName}`, { file: af.path, detail: af.url });
        if (["sitemap", "robots", "manifest"].includes(af.metadataName ?? "") && /\.(t|j)sx?$/.test(af.path)) {
          unknown.push({ construct: `generated ${af.metadataName}`, file: af.path, detail: "metadata route generated by code", hint: "serve it from an endpoint (src/api/...) or a public file" });
        }
        if (/image/.test(af.metadataName ?? "") && /\.(t|j)sx?$/.test(af.path)) {
          unknown.push({ construct: "generated Open Graph image", file: af.path, detail: "ImageResponse at build or request time", hint: "no equivalent; render it once to a public file" });
        }
      }
      continue;
    }
    const text = repo.read(af.path);
    const mod = graph.get(af.path);
    const sf = mod?.sf;
    switch (af.convention) {
      case "route": {
        if (!sf) break;
        handlerUrls.push(af.url);
        const methods: string[] = [];
        let usesContext = false;
        for (const exp of exportsOf(sf)) {
          if ((HTTP_METHODS as readonly string[]).includes(exp.name)) {
            methods.push(exp.name);
            const fn = exp.node;
            if (ts.isFunctionDeclaration(fn) && fn.parameters.length > 1) usesContext = true;
            if (ts.isVariableDeclaration(fn) && fn.initializer && !ts.isArrowFunction(fn.initializer) && !ts.isFunctionExpression(fn.initializer)) {
              unknown.push({ construct: "route handler built by a factory", file: af.path, line: exp.line, detail: `export const ${exp.name} = ${fn.initializer.getText(sf).slice(0, 60)}`, hint: "wrap the value in fetchHandler(...) by hand when it is a (Request) => Response function" });
            }
          } else if (SEGMENT_CONFIG.includes(exp.name)) {
            add("X5", "route segment config", { file: af.path, line: exp.line, detail: exp.name });
          } else if (!["type"].includes(exp.kind) && exp.name !== "default") {
            add("M3", "route handler module exports a non-method", { file: af.path, line: exp.line, detail: exp.name }, "guided");
          }
        }
        const underApi = af.url === "/api" || af.url.startsWith("/api/");
        add("M3", "route handlers", {
          file: af.path,
          lines: lines(af.path),
          detail: `${methods.join(", ")} ${af.url}${usesContext ? " (reads the context argument: params)" : ""}${underApi ? "" : " (outside /api)"}`,
        });
        for (const m of methods) add("M3", `route handler method ${m}`, { file: af.path, detail: af.url });
        if ((af.catchAll || af.optionalCatchAll) && !/\[\.\.\.nextauth\]/.test(af.path)) {
          unknown.push({ construct: "catch-all route handler", file: af.path, detail: af.url, hint: "the api() file router documents [param] folders only; test a [...param] folder or register the route by hand" });
        }
        if (/to(UI|Data)?(Message)?StreamResponse|create(UI|Data)?(Message)?StreamResponse|text\/event-stream|new ReadableStream/.test(text)) {
          add("M1", "route handler returning a stream", { file: af.path, detail: af.url });
        }
        if (af.path.match(/\[\.\.\.nextauth\]/)) {
          add("M5", "next-auth route handler", { file: af.path, lines: lines(af.path) });
        }
        break;
      }
      case "page": {
        add("M11", "pages", { file: af.path, lines: lines(af.path), detail: af.url });
        segmentConfig(sf, af.path, add);
        if (sf) {
          const def = defaultExportFunction(sf);
          const isAsync = def ? hasModifier(def, ts.SyntaxKind.AsyncKeyword) : false;
          const readsProps = def ? def.parameters.length > 0 : false;
          if ((isAsync || readsProps) && def && ts.isFunctionDeclaration(def) && propsOnlyAwaited(sf, def)) {
            add("X2", "page async only to read params/searchParams (codemod pages: hooks)", { file: af.path }, "mechanical");
          } else if (isAsync || readsProps) {
            add("X2", "page with server data", { file: af.path, detail: [isAsync && "async server component", readsProps && "reads props (params/searchParams)"].filter(Boolean).join(", ") });
          }
          metadataExports(sf, af.path, add);
          if (exportsOf(sf).some((e) => e.name === "generateStaticParams")) {
            unknown.push({ construct: "generateStaticParams", file: af.path, detail: af.url, hint: "pre-rendering: see rendering-modes.md of @putnami/web (paths())" });
          }
        }
        if (af.catchAll || af.optionalCatchAll) {
          add("X2", "catch-all page", { file: af.path, detail: `${af.url}: [...param] maps to a [...param] folder of @putnami/web${af.optionalCatchAll ? " (optional catch-all: also add the parent page)" : ""}` });
        }
        break;
      }
      case "layout": {
        const isRoot = af.segments.length === 0;
        segmentConfig(sf, af.path, add);
        if (isRoot) {
          add("M9", "root layout", { file: af.path, lines: lines(af.path) });
        } else if (af.groups.length && af.segments.every((s) => /^\(.+\)$/.test(s))) {
          add("M10", "route group layout", { file: af.path, lines: lines(af.path), detail: af.segments.join("/") });
        } else {
          add("X4", "nested layout", { file: af.path, lines: lines(af.path), detail: af.url });
        }
        if (sf) {
          metadataExports(sf, af.path, add);
          const def = defaultExportFunction(sf);
          if (def && hasModifier(def, ts.SyntaxKind.AsyncKeyword)) {
            add(isRoot ? "M9" : "M10", "async server layout (data → layout.loader.ts)", { file: af.path });
          }
          if (/<Suspense\b/.test(text)) {
            add("M18", "layout streaming a shell behind Suspense", { file: af.path, detail: "if the oracle shows clicks lost before hydration, mount the shell after hydration (F15)" });
          }
        }
        break;
      }
      case "error":
      case "not-found":
      case "global-error":
        add("X1", `${af.convention} file`, { file: af.path, lines: lines(af.path), detail: af.url }, af.convention === "global-error" ? "guided" : undefined);
        break;
      case "loading":
        unknown.push({ construct: "loading.tsx", file: af.path, detail: af.url, hint: "no loading convention in @putnami/web: wrap the slow part in <Suspense> in its layout or page" });
        break;
      case "template":
        unknown.push({ construct: "template.tsx", file: af.path, detail: af.url, hint: "no equivalent; a layout that remounts on navigation (key by location)" });
        break;
      case "default":
        unknown.push({ construct: "default.tsx (parallel routes)", file: af.path, detail: af.url, hint: "goes with parallel routes" });
        break;
      case "forbidden":
      case "unauthorized":
        unknown.push({ construct: `${af.convention}.tsx`, file: af.path, detail: af.url, hint: "render it from the error page on a 401/403" });
        break;
    }
  }
  const allUnderApi = handlerUrls.length > 0 && handlerUrls.every((u) => u === "/api" || u.startsWith("/api/"));

  const nextConfigFile = ["next.config.ts", "next.config.mjs", "next.config.js", "next.config.cjs"].find((f) => repo.exists(f));
  const nextConfigSf = nextConfigFile ? graph.get(nextConfigFile)?.sf : undefined;
  const inlinedEnv = new Set(nextConfigSf ? nextConfigEnvNames(nextConfigSf) : []);

  // ---------- module scan ----------
  const nextImports = new Map<string, { files: Set<string>; names: Set<string> }>();
  const authModules: string[] = [];
  const serverActionModules: string[] = [];
  for (const mod of graph.modules.values()) {
    const { path, sf } = mod;
    const isClient = clientModules.has(path);
    for (const imp of imports(sf)) {
      const spec = imp.specifier;
      if (spec === "next" || spec.startsWith("next/") || spec.startsWith("next-auth") || spec.startsWith("next-intl") || spec.startsWith("@vercel/") || spec.startsWith("botid") || spec === "server-only" || spec === "client-only") {
        const rec = nextImports.get(spec) ?? { files: new Set(), names: new Set() };
        rec.files.add(path);
        for (const n of imp.named) rec.names.add(n.name);
        if (imp.defaultName) rec.names.add("default");
        nextImports.set(spec, rec);
      }
      switch (spec) {
        case "next/navigation": {
          add("M12", "next/navigation imports", { file: path, line: imp.line, detail: imp.named.map((n) => n.name).join(", ") });
          const unsupported = imp.named.filter((n) => !NAVIGATION_SHIM.has(n.name) && !n.typeOnly);
          for (const n of unsupported) {
            unknown.push({ construct: `next/navigation ${n.name}`, file: path, line: imp.line, detail: "not in the compat module", hint: "extend templates/compat/navigation.ts" });
          }
          if (!isClient && imp.named.some((n) => ["redirect", "notFound", "permanentRedirect"].includes(n.name))) {
            add("M4", "redirect()/notFound() in server code", { file: path, line: imp.line, detail: "throw a 307 Response / NotFoundException from a loader or endpoint" }, "guided");
          }
          break;
        }
        case "next/link":
          add("M13", "next/link", { file: path, line: imp.line });
          break;
        case "next/image":
          add("M13", "next/image", { file: path, line: imp.line });
          break;
        case "next/form":
          add("M13", "next/form", { file: path, line: imp.line });
          break;
        case "next/headers":
          add("X3", "next/headers", { file: path, line: imp.line, detail: imp.named.map((n) => n.name).join(", ") });
          break;
        case "next/script":
          add("M15", "next/script", { file: path, line: imp.line });
          break;
        case "next/font/google":
        case "next/font/local":
          add("M15", "next/font", { file: path, line: imp.line, detail: imp.named.map((n) => n.name).join(", ") || "local" });
          break;
        case "next/dynamic":
          add("X6", "next/dynamic", { file: path, line: imp.line });
          break;
        case "next/server": {
          for (const n of imp.named) {
            if (n.name === "after") add("M15", "after() of next/server", { file: path, line: imp.line, detail: "a long-running server keeps the promise: call it directly" });
            else if (["NextResponse", "NextRequest"].includes(n.name)) add("M3", "next/server NextRequest/NextResponse", { file: path, line: imp.line, detail: n.name });
            else if (["userAgent", "connection", "unstable_after"].includes(n.name)) unknown.push({ construct: `next/server ${n.name}`, file: path, line: imp.line, detail: "not mapped", hint: "read the request headers instead" });
            else if (!["NextFetchEvent", "NextMiddleware", "MiddlewareConfig"].includes(n.name)) unknown.push({ construct: `next/server ${n.name}`, file: path, line: imp.line, detail: "not mapped" });
          }
          break;
        }
        case "next/cache":
          unknown.push({ construct: "next/cache", file: path, line: imp.line, detail: imp.named.map((n) => n.name).join(", "), hint: "no data cache in Putnami; revalidatePath/Tag become no-ops or explicit cache invalidation (see @putnami/application cache.md)" });
          break;
        case "next/og":
          unknown.push({ construct: "next/og ImageResponse", file: path, line: imp.line, detail: "dynamic Open Graph images", hint: "no equivalent; pre-render to public files" });
          break;
        case "next/router":
        case "next/head":
        case "next/document":
        case "next/app":
          unknown.push({ construct: spec, file: path, line: imp.line, detail: "Pages Router API", hint: "not covered" });
          break;
        case "server-only":
          add("M15", "server-only import", { file: path, line: imp.line, detail: "remove: the package throws under Bun without the react-server condition" });
          break;
        case "next-auth/react":
          add("M6", "next-auth/react imports", { file: path, line: imp.line, detail: imp.named.map((n) => n.name).join(", ") });
          break;
        case "next-auth/jwt":
          add("M5", "next-auth/jwt (getToken)", { file: path, line: imp.line, detail: "read the session with auth() instead" });
          break;
        default:
          if (spec === "next-auth" || spec.startsWith("next-auth/providers") || spec.startsWith("@auth/")) {
            add("M5", "next-auth imports", { file: path, line: imp.line, detail: `${spec}: ${imp.named.map((n) => n.name).join(", ") || imp.defaultName || ""}` });
          } else if (spec.startsWith("@vercel/") || spec.startsWith("botid")) {
            add("M15", `Vercel package ${spec}`, { file: path, line: imp.line, detail: imp.named.map((n) => n.name).join(", ") });
          } else if (spec.startsWith("next/") && !NEXT_MODULES[spec] && !["next/cache", "next/og"].includes(spec)) {
            unknown.push({ construct: spec, file: path, line: imp.line, detail: imp.named.map((n) => n.name).join(", "), hint: "a next/* module the kit does not map" });
          } else if (spec === "next") {
            add("M9", "types of next (Metadata, NextConfig...)", { file: path, line: imp.line, detail: imp.named.map((n) => n.name).join(", ") });
          } else if (AUTH_LIBRARIES[spec] || Object.keys(AUTH_LIBRARIES).some((k) => spec.startsWith(`${k}/`))) {
            const lib = AUTH_LIBRARIES[spec] ?? spec;
            unknown.push({ construct: `auth library ${lib}`, file: path, line: imp.line, detail: spec, hint: "the kit's auth templates replace next-auth only; keep the library if it speaks Fetch Request/Response, else rewrite on cookie sessions" });
          } else if (/\.(png|jpe?g|gif|svg|webp|avif)$/.test(spec)) {
            unknown.push({ construct: "static image import", file: path, line: imp.line, detail: spec, hint: "Bun's bundler can import files as URLs; check the client build or move the image to public/" });
          }
      }
    }

    // NextAuth(...) call: the app's auth module
    walk(sf, (node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "NextAuth") {
        authModules.push(path);
        add("M5", "next-auth configuration (NextAuth(...))", { file: path, lines: repo.lines(path), line: lineOf(sf, node) });
      }
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "fetch" && node.arguments[1] && ts.isObjectLiteralExpression(node.arguments[1])) {
        const opts = node.arguments[1];
        const nextOpt = property(opts, "next");
        const cacheOpt = property(opts, "cache");
        if (nextOpt) add("M16", "fetch with next options", { file: path, line: lineOf(sf, node), detail: nextOpt.initializer.getText(sf) });
        if (cacheOpt && /force-cache/.test(cacheOpt.initializer.getText(sf))) add("M16", "fetch with cache: force-cache", { file: path, line: lineOf(sf, node), detail: "the Next.js data cache; drop or cache explicitly" }, "guided");
      }
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const callee = node.expression.getText(sf);
        if (callee === "NextResponse.redirect") add("M4", "NextResponse.redirect", { file: path, line: lineOf(sf, node) });
        if (callee === "NextResponse.rewrite") unknown.push({ construct: "NextResponse.rewrite", file: path, line: lineOf(sf, node), detail: "rewrite in middleware", hint: "call the target handler or redirect" });
        if (/^(window\.)?history\.(pushState|replaceState)$/.test(callee)) {
          add("M12", "history.pushState/replaceState called by the app", { file: path, line: lineOf(sf, node), detail: "usePathname of the compat module follows these calls (Next.js did)" });
        }
      }
      // inline "use server" in a function body
      if ((ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) && node.body && ts.isBlock(node.body)) {
        const first = node.body.statements[0];
        if (first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) && first.expression.text === "use server") {
          unknown.push({ construct: "inline server action", file: path, line: lineOf(sf, node), detail: "\"use server\" inside a function", hint: "move the function to a \"use server\" module, then generate server-actions" });
        }
      }
    });

    // M8: server action modules
    if (mod.directives.includes("use server")) {
      serverActionModules.push(path);
      const actions = exportsOf(sf).filter((e) => e.kind !== "type");
      add("M8", "server action modules", { file: path, lines: lines(path), detail: actions.map((a) => a.name).join(", ") });
      for (const a of actions) add("M8", "server actions", { file: path, line: a.line, detail: a.name });
      for (const importer of graph.importersOf(path)) {
        add("M8", "server action call sites", { file: importer, detail: `${clientModules.has(importer) ? "client" : "server"} importer of ${path}` });
      }
    }

    // M14: process.env in client modules
    if (isClient) {
      for (const read of processEnvReads(sf)) {
        let construct: string;
        let kind: Kind | undefined;
        if (/base_?path/i.test(read.name)) construct = "client base path read (drop with codemod client-env --drop-base-path NAME)";
        else if (read.name === "NODE_ENV") construct = "client process.env.NODE_ENV (inlined by Next.js; undefined in the Putnami client, F11)";
        else if (read.name.startsWith("NEXT_PUBLIC_") || inlinedEnv.has(read.name)) {
          construct = "client process.env inlined by Next.js (NEXT_PUBLIC_* or next.config env): needs a value in the browser";
          kind = "guided";
        } else construct = "client process.env of a server-only variable (undefined in the browser, as under Next.js)";
        add("M14", construct, { file: path, line: read.line, detail: read.name }, kind);
      }
    }
  }

  // M5 call sites: importers of the next-auth module
  for (const authModule of authModules) {
    for (const importer of graph.importersOf(authModule)) {
      add("M5", "importers of the next-auth module", { file: importer, detail: `imports ${authModule}` });
    }
  }

  // ---------- M7: middleware ----------
  for (const dir of [srcRoot, ""].filter((d, i, a) => a.indexOf(d) === i)) {
    for (const name of ["middleware", "proxy"]) {
      for (const ext of [".ts", ".js", ".mjs", ".tsx"]) {
        const file = dir ? `${dir}/${name}${ext}` : `${name}${ext}`;
        if (!repo.exists(file)) continue;
        const sf = graph.get(file)?.sf;
        let matcher: unknown;
        if (sf) {
          for (const stmt of sf.statements) {
            if (ts.isVariableStatement(stmt)) {
              for (const decl of stmt.declarationList.declarations) {
                if (ts.isIdentifier(decl.name) && decl.name.text === "config" && decl.initializer && ts.isObjectLiteralExpression(decl.initializer)) {
                  matcher = literalValue(property(decl.initializer, "matcher")?.initializer);
                }
              }
            }
          }
        }
        add("M7", "middleware", { file, lines: lines(file), detail: `matcher: ${matcher === undefined ? "none (every request)" : JSON.stringify(matcher)}` });
      }
    }
  }

  // a middleware outside the conventional place (copied in by a build step)
  for (const mod of graph.modules.values()) {
    if (/^(src\/)?(middleware|proxy)\.(t|j)sx?$/.test(mod.path) && (!srcRoot || mod.path.startsWith(`${srcRoot}/`) || !mod.path.includes("/"))) continue;
    const exps = exportsOf(mod.sf).map((e) => e.name);
    const hasConfig = exps.includes("config") && /matcher/.test(repo.read(mod.path));
    const hasFn = exps.some((n) => n === "middleware" || n === "proxy") || (exps.includes("default") && /NextResponse|NextRequest/.test(repo.read(mod.path)));
    if (hasConfig && hasFn) {
      add("M7", "middleware outside the app's root (a build step copies it in?)", { file: mod.path, lines: lines(mod.path), detail: "exports config.matcher and a middleware function" });
    }
  }

  // ---------- M15: instrumentation, next.config ----------
  for (const dir of [srcRoot, ""].filter((d, i, a) => a.indexOf(d) === i)) {
    for (const name of ["instrumentation", "instrumentation-client"]) {
      for (const ext of [".ts", ".js"]) {
        const file = dir ? `${dir}/${name}${ext}` : `${name}${ext}`;
        if (repo.exists(file)) add("M15", "instrumentation", { file, lines: lines(file), detail: "OpenTelemetry → telemetry() of Putnami (OTEL_EXPORTER_OTLP_ENDPOINT); client instrumentation → a module the root layout imports" });
      }
    }
  }
  const nextConfig = ["next.config.ts", "next.config.mjs", "next.config.js", "next.config.cjs"].find((f) => repo.exists(f));
  if (nextConfig) {
    add("M15", "next.config", { file: nextConfig, lines: lines(nextConfig) });
    const sf = graph.get(nextConfig)?.sf;
    if (sf) {
      for (const key of nextConfigKeys(sf)) {
        const known = KNOWN_NEXT_CONFIG_KEYS[key];
        if (known) {
          add("M15", "next.config keys", { file: nextConfig, detail: `${key}: ${known}` });
        } else if (["rewrites", "redirects", "headers"].includes(key)) {
          unknown.push({ construct: `next.config ${key}`, file: nextConfig, detail: key, hint: key === "headers" ? "set them in an http() middleware" : "an http() middleware answering a 307/308 or calling the target route" });
        } else if (key === "i18n") {
          unknown.push({ construct: "next.config i18n", file: nextConfig, detail: "locale routing", hint: "see localization in @putnami/web docs" });
        } else {
          unknown.push({ construct: `next.config ${key}`, file: nextConfig, detail: key, hint: "check what it changes" });
        }
      }
      if (/with[A-Z]\w*\(/.test(repo.read(nextConfig))) {
        const wrappers = [...repo.read(nextConfig).matchAll(/\b(with[A-Z]\w*)\(/g)].map((m) => m[1]);
        add("M15", "next.config plugins", { file: nextConfig, detail: [...new Set(wrappers)].join(", ") + ": drop with the package they come from" });
      }
    }
  }

  // ---------- dependencies ----------
  for (const [name, range] of Object.entries(deps)) {
    if (name.startsWith("@vercel/") || name === "botid" || name === "vercel") {
      add("M15", "Vercel packages", { file: "package.json", detail: `${name}@${range}` });
    }
    if (name === "next-auth" || name.startsWith("@auth/")) add("M5", "next-auth package", { file: "package.json", detail: `${name}@${range}` });
    if (["next-intl", "next-i18next", "next-international"].includes(name)) {
      unknown.push({ construct: `i18n library ${name}`, file: "package.json", detail: range, hint: "Next.js-bound i18n: port to the localization of @putnami/web or a framework-free library" });
    }
    if (name === "@prisma/client" || name === "prisma") {
      notes.push(`Prisma (${name}@${range}) runs under Bun; generate the client in the build (a plugin or a pre-build step) as the build script did.`);
    }
    if (["next-themes"].includes(name)) {
      notes.push(`${name} injects an inline script: allow it in the page CSP (F12).`);
    }
    if (name.startsWith("@next/") || name === "eslint-config-next") {
      add("M20", "Next.js tooling packages", { file: "package.json", detail: `${name}@${range}: drop` });
    }
  }

  // ---------- M17: build-time migrations ----------
  const scripts = repo.packageJson().scripts ?? {};
  for (const [name, cmd] of Object.entries(scripts)) {
    if (/migrat|drizzle-kit|prisma (migrate|db push)/.test(cmd) && /build|start|postinstall|prestart/.test(name)) {
      add("M17", "build-time migrations", { file: "package.json", detail: `scripts.${name}: ${cmd}` });
    }
  }
  // build steps besides `next build` (generated clients, bundled scripts, data files)
  const buildChain = new Set<string>();
  const follow = (name: string, depth = 0) => {
    const cmd = scripts[name];
    if (!cmd || depth > 4 || buildChain.has(name)) return;
    buildChain.add(name);
    for (const m of cmd.matchAll(/(?:npm-run-all|run-s|run-p)\s+([^&|;]+)/g)) for (const n of (m[1] as string).split(/\s+/)) if (n && !n.startsWith("-")) follow(n, depth + 1);
    for (const m of cmd.matchAll(/(?:pnpm|npm|yarn|bun)\s+(?:run\s+)?([\w:.-]+)/g)) follow(m[1] as string, depth + 1);
  };
  follow("build");
  follow("prebuild");
  for (const name of buildChain) {
    const cmd = scripts[name] as string;
    if (/^(npm-run-all|run-s|run-p)\b/.test(cmd) || /\bnext build\b/.test(cmd) || /^(pnpm|npm|yarn|bun) (run )?[\w:.-]+$/.test(cmd)) continue;
    if (/migrat|drizzle-kit|prisma (migrate|db push)/.test(cmd)) continue;
    add("M17", "build steps besides next build", { file: "package.json", detail: `scripts.${name}: ${cmd}` }, "guided");
  }

  // ---------- M19: package manager ----------
  const lockfiles = ["pnpm-lock.yaml", "package-lock.json", "yarn.lock", "bun.lock", "bun.lockb", "npm-shrinkwrap.json"].filter((f) => repo.exists(f));
  const pm = repo.packageJson().packageManager ?? (lockfiles[0] ? { "pnpm-lock.yaml": "pnpm", "package-lock.json": "npm", "yarn.lock": "yarn", "bun.lock": "bun", "bun.lockb": "bun", "npm-shrinkwrap.json": "npm" }[lockfiles[0]] : null);
  add("M19", "package manager and lockfile", { file: lockfiles[0] ?? "package.json", lines: lockfiles[0] ? lines(lockfiles[0]) : undefined, detail: `${pm ?? "unknown"}; ${Object.keys(deps).length} direct dependencies` });
  if (!lockfiles.length) unknown.push({ construct: "no lockfile", detail: "nothing to freeze: versions will be re-resolved", hint: "install once with the old package manager to get a lockfile first" });
  if (lockfiles.includes("bun.lockb")) unknown.push({ construct: "binary bun.lockb", file: "bun.lockb", detail: "freeze-deps reads the text bun.lock", hint: "run `bun install --save-text-lockfile` first" });
  for (const f of [".husky/pre-commit", ".lintstagedrc", ".lintstagedrc.json", "lint-staged.config.js"]) {
    if (repo.exists(f)) add("M20", "git hooks", { file: f, detail: "they call the old package manager; `putnami lint` replaces them" });
  }

  // ---------- M20: lint and TypeScript config ----------
  for (const f of ["biome.json", "biome.jsonc", ".eslintrc", ".eslintrc.json", ".eslintrc.js", ".eslintrc.cjs", "eslint.config.js", "eslint.config.mjs", "eslint.config.ts", ".prettierrc", ".prettierrc.json", "prettier.config.js"]) {
    if (repo.exists(f)) add("M20", "lint config", { file: f, lines: lines(f), detail: f.startsWith("biome") ? "keep it as the root biome.json, re-rooted (F16)" : "putnami lint runs Biome: port the rules or keep ESLint as a script" });
  }
  if (repo.exists("tsconfig.json")) {
    const tsconfig = parseJsonc(repo.read("tsconfig.json")) as { compilerOptions?: Record<string, unknown> };
    const co = tsconfig.compilerOptions ?? {};
    add("M20", "tsconfig", { file: "tsconfig.json", detail: `paths: ${JSON.stringify(co.paths ?? {})}; strict: ${co.strict ?? false}; the workspace adds noPropertyAccessFromIndexSignature and noImplicitReturns (F3)` });
  }

  for (const f of ["vitest.config.ts", "vitest.config.mts", "vitest.config.js", "jest.config.js", "jest.config.ts", "jest.config.cjs"]) {
    if (repo.exists(f)) add("M20", "unit test runner", { file: f, detail: "`putnami test` runs bun test: most vitest/jest APIs work; port mocks and the config's setup files" }, "guided");
  }

  // ---------- X7: styling ----------
  const postcss = ["postcss.config.mjs", "postcss.config.js", "postcss.config.cjs"].find((f) => repo.exists(f));
  if (postcss) {
    const text = repo.read(postcss).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    if (/tailwindcss/.test(text) && !/autoprefixer|postcss-[a-z]/.test(text.replace(/@tailwindcss\/postcss/, ""))) {
      add("X7", "PostCSS config (Tailwind only)", { file: postcss, detail: "drop it; install tailwindcss and bun-plugin-tailwind" });
    } else {
      unknown.push({ construct: "PostCSS plugins", file: postcss, detail: "plugins other than Tailwind", hint: "Bun's CSS build has no PostCSS step" });
    }
  }
  const cssModules = repo.files().filter((f) => /\.module\.(css|scss|sass)$/.test(f));
  if (cssModules.length) add("X7", "CSS Modules", { file: cssModules[0] as string, detail: `${cssModules.length} files; supported by @putnami/web` });
  const sass = repo.files().filter((f) => /\.(scss|sass)$/.test(f));
  if (sass.length) unknown.push({ construct: "Sass", file: sass[0], detail: `${sass.length} files`, hint: "Bun's CSS build does not compile Sass" });

  // ---------- assemble ----------
  const findingList = [...findings.values()].map((f) => {
    // de-duplicate items
    const seen = new Set<string>();
    f.items = f.items.filter((i) => {
      const k = `${i.file}:${i.line ?? ""}:${i.detail ?? ""}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return f;
  });
  findingList.sort((a, b) => entryOrder(a.entry) - entryOrder(b.entry) || a.construct.localeCompare(b.construct));

  const nextImportList = [...nextImports.entries()]
    .map(([module, rec]) => ({
      module,
      files: rec.files.size,
      names: [...rec.names].sort(),
      entry: NEXT_MODULES[module] ?? (module.startsWith("next-auth") ? (module === "next-auth/react" ? "M6" : "M5") : module.startsWith("@vercel/") || module.startsWith("botid") || module === "server-only" ? "M15" : null),
    }))
    .sort((a, b) => b.files - a.files || a.module.localeCompare(b.module));

  return {
    tool: "next-to-putnami inventory",
    repository: root,
    app: {
      appDir,
      srcRoot,
      aliases: repo.aliases(),
      packageManager: pm ?? null,
      lockfile: lockfiles[0] ?? null,
      routeHandlerPrefix: handlerUrls.length ? (allUnderApi ? "/api" : "") : null,
    },
    findings: findingList,
    nextImports: nextImportList,
    unknown: dedupeUnknown(unknown),
    notes,
    estimate: estimate(findingList, unknown.length),
  };
}

function entryOrder(id: string): number {
  const n = Number(id.slice(1));
  return (id.startsWith("M") ? 0 : 100) + n;
}

function dedupeUnknown(list: Unknown[]): Unknown[] {
  const seen = new Set<string>();
  return list.filter((u) => {
    const k = `${u.construct}:${u.file}:${u.line}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function defaultExportFunction(sf: ts.SourceFile): ts.FunctionLikeDeclaration | undefined {
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && hasModifier(stmt, ts.SyntaxKind.DefaultKeyword)) return stmt;
    if (ts.isExportAssignment(stmt)) {
      const e = stmt.expression;
      if (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) return e;
      if (ts.isIdentifier(e)) {
        for (const s of sf.statements) {
          if (ts.isFunctionDeclaration(s) && s.name?.text === e.text) return s;
          if (ts.isVariableStatement(s)) {
            for (const d of s.declarationList.declarations) {
              if (ts.isIdentifier(d.name) && d.name.text === e.text && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) return d.initializer;
            }
          }
        }
      }
    }
  }
  return undefined;
}

function segmentConfig(sf: ts.SourceFile | undefined, path: string, add: (entry: string, construct: string, item: Item, kind?: Kind) => void) {
  if (!sf) return;
  for (const exp of exportsOf(sf)) {
    if (SEGMENT_CONFIG.includes(exp.name)) add("X5", "route segment config in pages and layouts", { file: path, line: exp.line, detail: exp.name }, "guided");
  }
}

function metadataExports(sf: ts.SourceFile, path: string, add: (entry: string, construct: string, item: Item, kind?: Kind) => void) {
  for (const exp of exportsOf(sf)) {
    if (["metadata", "generateMetadata", "viewport", "generateViewport"].includes(exp.name)) {
      add("M9", `${exp.name} export`, { file: path, line: exp.line, detail: exp.name === "generateMetadata" ? "dynamic: <Title>/<Meta> from loader data" : "static: <Title>/<Meta> in the layout or page" });
    }
  }
}

/** The top-level object literal of `next.config`, through wrappers and variables. */
export function nextConfigObject(sf: ts.SourceFile): ts.ObjectLiteralExpression | undefined {
  const vars = new Map<string, ts.Expression>();
  for (const stmt of sf.statements) {
    if (ts.isVariableStatement(stmt)) {
      for (const d of stmt.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.initializer) vars.set(d.name.text, d.initializer);
      }
    }
  }
  const resolveExpr = (e: ts.Expression | undefined, depth = 0): ts.ObjectLiteralExpression | undefined => {
    if (!e || depth > 6) return undefined;
    if (ts.isObjectLiteralExpression(e)) return e;
    if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e)) return resolveExpr(e.expression, depth + 1);
    if (ts.isIdentifier(e)) return resolveExpr(vars.get(e.text), depth + 1);
    if (ts.isCallExpression(e)) {
      for (const a of e.arguments) {
        const r = resolveExpr(a, depth + 1);
        if (r) return r;
      }
      return resolveExpr(e.expression, depth + 1);
    }
    if (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) {
      if (ts.isBlock(e.body)) {
        for (const st of e.body.statements) if (ts.isReturnStatement(st)) return resolveExpr(st.expression, depth + 1);
        return undefined;
      }
      return resolveExpr(e.body, depth + 1);
    }
    return undefined;
  };
  for (const stmt of sf.statements) {
    if (ts.isExportAssignment(stmt)) return resolveExpr(stmt.expression);
    // module.exports = ...
    if (ts.isExpressionStatement(stmt) && ts.isBinaryExpression(stmt.expression) && stmt.expression.left.getText(sf) === "module.exports") {
      return resolveExpr(stmt.expression.right);
    }
  }
  return undefined;
}

function nextConfigKeys(sf: ts.SourceFile): string[] {
  const obj = nextConfigObject(sf);
  if (!obj) return [];
  const keys = new Set<string>();
  const collect = (o: ts.ObjectLiteralExpression, depth: number) => {
    for (const p of o.properties) {
      if ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isShorthandPropertyAssignment(p)) && p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) {
        keys.add(p.name.text);
      } else if (ts.isSpreadAssignment(p) && depth < 3) {
        // `...(cond ? { a } : {})`
        walk(p.expression, (n) => {
          if (ts.isObjectLiteralExpression(n) && (n.parent === p.expression || ts.isConditionalExpression(n.parent) || ts.isParenthesizedExpression(n.parent))) collect(n, depth + 1);
        });
      }
    }
  };
  collect(obj, 0);
  return [...keys];
}

/** Names of `env` in next.config: values Next.js inlines into every bundle. */
export function nextConfigEnvNames(sf: ts.SourceFile): string[] {
  const obj = nextConfigObject(sf);
  const env = obj && property(obj, "env");
  if (!env || !ts.isObjectLiteralExpression(env.initializer)) return [];
  return env.initializer.properties.map((p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : "")).filter(Boolean);
}

function estimate(findings: Finding[], unknownCount: number): Plan["estimate"] {
  const byEntry = new Map<string, number>();
  const counted = new Set<string>();
  for (const f of findings) {
    const entry = CATALOG[f.entry];
    if (!entry) continue;
    let minutes = byEntry.get(f.entry) ?? 0;
    if (!counted.has(f.entry)) {
      minutes += entry.fixedMinutes;
      counted.add(f.entry);
    }
    // count items once per file for the main constructs, per occurrence for the others
    if (!/route handler method|server action modules|next\/server NextRequest/.test(f.construct)) {
      minutes += (f.kind === "mechanical" && entry.kind !== "mechanical" ? 0.5 : entry.perItemMinutes) * f.items.length;
    }
    byEntry.set(f.entry, minutes);
  }
  const byKind: Record<string, number> = { mechanical: 0, guided: 0, rewrite: 0 };
  for (const [id, minutes] of byEntry) {
    const kind = CATALOG[id]?.kind ?? "guided";
    byKind[kind] = (byKind[kind] ?? 0) + minutes;
  }
  const unknownMinutes = unknownCount * UNKNOWN_MINUTES_PER_ITEM;
  const total = Object.values(byKind).reduce((a, b) => a + b, 0) + unknownMinutes;
  return {
    basis:
      "Estimate, at phase A's manual rates (MAPPING.md costs: a fixed cost per entry met, plus a cost per file or occurrence); unknown constructs at a flat 15 minutes each. The codemods should cut the mechanical share; phase C measures by how much.",
    byKind: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, Math.round(v)])),
    unknownMinutes,
    totalMinutes: Math.round(total),
    byEntry: [...byEntry.entries()].map(([entry, minutes]) => ({ entry, minutes: Math.round(minutes * 10) / 10 })).sort((a, b) => entryOrder(a.entry) - entryOrder(b.entry)),
  };
}

