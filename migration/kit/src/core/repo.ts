// Reads a Next.js repository: its files, manifest, TypeScript path aliases and
// App Router directory. Nothing here knows any particular app.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix, relative } from "node:path";

export const SOURCE_EXT = [".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".mjs", ".cjs"];
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  ".turbo",
  ".vercel",
  ".putnami",
  "dist",
  "build",
  "out",
  "coverage",
]);

export type PackageJson = {
  name?: string;
  packageManager?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  overrides?: Record<string, string>;
  resolutions?: Record<string, string>;
  workspaces?: string[] | { packages?: string[] };
  pnpm?: { overrides?: Record<string, string> };
  [key: string]: unknown;
};

export class Repo {
  readonly root: string;
  private fileCache?: string[];
  private textCache = new Map<string, string>();

  constructor(root: string) {
    this.root = root;
  }

  /** Every file of the repository, as POSIX paths relative to the root. */
  files(): string[] {
    if (!this.fileCache) {
      const out: string[] = [];
      const walk = (dir: string) => {
        for (const entry of readdirSync(join(this.root, dir), { withFileTypes: true })) {
          if (entry.isDirectory()) {
            if (SKIP_DIRS.has(entry.name)) continue;
            walk(dir ? `${dir}/${entry.name}` : entry.name);
          } else if (entry.isFile()) {
            out.push(dir ? `${dir}/${entry.name}` : entry.name);
          }
        }
      };
      walk("");
      this.fileCache = out.sort();
    }
    return this.fileCache;
  }

  sourceFiles(): string[] {
    return this.files().filter((f) => isSource(f) && !f.endsWith(".d.ts"));
  }

  exists(path: string): boolean {
    return existsSync(join(this.root, path));
  }

  isDir(path: string): boolean {
    return this.exists(path) && statSync(join(this.root, path)).isDirectory();
  }

  read(path: string): string {
    let text = this.textCache.get(path);
    if (text === undefined) {
      text = readFileSync(join(this.root, path), "utf8");
      this.textCache.set(path, text);
    }
    return text;
  }

  lines(path: string): number {
    const text = this.read(path);
    if (!text) return 0;
    return text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length;
  }

  packageJson(path = "package.json"): PackageJson {
    return this.exists(path) ? (JSON.parse(this.read(path)) as PackageJson) : {};
  }

  /** All dependency names of the root manifest, with their ranges. */
  dependencies(): Record<string, string> {
    const pkg = this.packageJson();
    return { ...pkg.devDependencies, ...pkg.optionalDependencies, ...pkg.dependencies };
  }

  /** The App Router directory: `app` or `src/app`, or null. */
  appDir(): string | null {
    for (const dir of ["app", "src/app"]) {
      if (this.isDir(dir)) return dir;
    }
    return null;
  }

  /** `src` when the app keeps its code under `src/`, else the root (""). */
  srcRoot(): string {
    return this.appDir() === "src/app" ? "src" : "";
  }

  /** Path aliases that replace the tsconfig's (after a layout move). */
  aliasOverride?: Alias[];

  /** TypeScript `paths` of the root tsconfig, as prefix → target directory. */
  aliases(): Alias[] {
    if (this.aliasOverride) return this.aliasOverride;
    for (const name of ["tsconfig.json", "jsconfig.json"]) {
      if (!this.exists(name)) continue;
      const config = parseJsonc(this.read(name)) as {
        compilerOptions?: { baseUrl?: string; paths?: Record<string, string[]> };
      };
      const baseUrl = config.compilerOptions?.baseUrl ?? ".";
      const paths = config.compilerOptions?.paths ?? {};
      return Object.entries(paths)
        .filter(([key, targets]) => key.endsWith("/*") && targets[0]?.endsWith("/*"))
        .map(([key, targets]) => ({
          prefix: key.slice(0, -1),
          target: posix.normalize(posix.join(baseUrl, (targets[0] as string).slice(0, -1))).replace(/^\.\/?/, ""),
        }));
    }
    return [];
  }

  /**
   * The repository file an import specifier of `from` points to, or null for
   * a package import or a file that does not exist.
   */
  resolveImport(from: string, specifier: string): string | null {
    if (!this.fileSet) this.fileSet = new Set(this.files());
    return resolveSpecifier(from, specifier, this.fileSet, this.aliases());
  }
  private fileSet?: Set<string>;

  relative(abs: string): string {
    return relative(this.root, abs).split("\\").join("/");
  }
}

export type Alias = { prefix: string; target: string };

export function isSource(path: string): boolean {
  return SOURCE_EXT.some((ext) => path.endsWith(ext));
}

/** JSON with comments and trailing commas (tsconfig.json, biome.jsonc). */
export function parseJsonc(text: string): unknown {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === "\\") {
        out += text[++i] ?? "";
      } else if (c === '"') {
        inString = false;
      }
      continue;
    }
    if (c === '"') {
      inString = true;
      out += c;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i++;
    } else {
      out += c;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

export function lineCount(text: string): number {
  if (!text) return 0;
  return text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length;
}

/** Resolves an import specifier against a set of files and path aliases. */
export function resolveSpecifier(from: string, specifier: string, files: Set<string>, aliases: Alias[]): string | null {
  let base: string | null = null;
  if (specifier.startsWith(".")) {
    base = posix.normalize(posix.join(posix.dirname(from), specifier));
  } else {
    for (const alias of aliases) {
      if (specifier.startsWith(alias.prefix)) {
        base = posix.normalize(posix.join(alias.target || ".", specifier.slice(alias.prefix.length)));
        break;
      }
    }
  }
  if (base === null) return null;
  base = base.replace(/^\.\//, "");
  const candidates = [base, ...SOURCE_EXT.map((ext) => base + ext), ...SOURCE_EXT.map((ext) => `${base}/index${ext}`)];
  const jsMatch = base.match(/^(.*)\.(m|c)?jsx?$/);
  if (jsMatch) candidates.push(`${jsMatch[1]}.ts`, `${jsMatch[1]}.tsx`);
  return candidates.find((c) => files.has(c)) ?? null;
}

/** The specifier that reaches `target` from `from`, in the style of `previous`. */
export function specifierFor(from: string, target: string, previous: string, aliases: Alias[]): string {
  const hadExt = /\.(m|c)?(t|j)sx?$/.test(previous);
  const hadIndex = /(^|\/)index$/.test(previous);
  let path = target;
  if (!hadExt) path = path.replace(/\.(m|c)?(t|j)sx?$/, "");
  if (!hadExt && !hadIndex) path = path.replace(/\/index$/, "");
  if (!previous.startsWith(".")) {
    const alias = [...aliases].sort((a, b) => b.target.length - a.target.length).find((a) => path.startsWith(a.target));
    if (alias) return alias.prefix + path.slice(alias.target.length);
  }
  let rel = posix.relative(posix.dirname(from), path);
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel;
}
