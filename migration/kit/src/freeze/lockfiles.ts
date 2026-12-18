// Readers of the lockfiles of pnpm, npm, yarn (classic and berry) and bun:
// each returns the version every direct dependency resolved to, and every
// version of every package in the tree.
import { parseJsonc } from "../core/repo";

export type Resolution = {
  manager: "pnpm" | "npm" | "yarn" | "bun";
  lockfile: string;
  /** Direct dependency name → resolved version (root importer only). */
  direct: Map<string, string>;
  /** Package name → every version resolved in the tree. */
  versions: Map<string, Set<string>>;
  /** Packages that are links, workspaces or local files: never pinned. */
  local: Set<string>;
  /** Overrides the old manager already applied (pnpm.overrides, resolutions). */
  managerOverrides: Map<string, string>;
};

function addVersion(versions: Map<string, Set<string>>, name: string, version: string) {
  if (!name || !version) return;
  const set = versions.get(name) ?? new Set<string>();
  set.add(version);
  versions.set(name, set);
}

/** `name@1.2.3(peer@1)` or `/name@1.2.3` or `/@scope/name/1.2.3_peer` → [name, version]. */
export function splitPnpmKey(key: string): [string, string] | null {
  let k = key.replace(/^\//, "");
  const paren = k.indexOf("(");
  if (paren > 0) k = k.slice(0, paren);
  // pnpm v5: /name/1.2.3_peer@1 or /@scope/name/1.2.3
  const v5 = k.match(/^((?:@[^/]+\/)?[^/@][^/]*)\/(\d[^/]*)$/);
  if (v5) return [v5[1] as string, (v5[2] as string).replace(/_.*$/, "")];
  const at = k.lastIndexOf("@");
  if (at > 0) {
    let version = k.slice(at + 1);
    version = version.replace(/_.*$/, "");
    return [k.slice(0, at), version];
  }
  // pnpm v5: /name/1.2.3 or /@scope/name/1.2.3
  const slash = k.lastIndexOf("/");
  if (slash > 0) return [k.slice(0, slash), k.slice(slash + 1).replace(/_.*$/, "")];
  return null;
}

function cleanPnpmVersion(v: string): string {
  const paren = v.indexOf("(");
  return (paren > 0 ? v.slice(0, paren) : v).replace(/_.*$/, "");
}

export function readPnpm(text: string): Resolution {
  // pnpm 10+ can write two YAML documents: its own environment, then the lockfile.
  const parsed = Bun.YAML.parse(text) as unknown;
  const docs = (Array.isArray(parsed) ? parsed : [parsed]) as Record<string, unknown>[];
  const rootDeps = (d: Record<string, unknown>) => {
    const imp = (d.importers as Record<string, Record<string, unknown>> | undefined)?.["."];
    return imp ? Object.keys(imp.dependencies ?? {}).length + Object.keys(imp.devDependencies ?? {}).length : Object.keys((d.dependencies as object) ?? {}).length;
  };
  const chosen = docs.reduce((best, d) => (rootDeps(d) > rootDeps(best) ? d : best), docs[docs.length - 1] ?? {});
  const doc = chosen as {
    importers?: Record<string, Record<string, Record<string, { version: string } | string>>>;
    dependencies?: Record<string, { version: string } | string>;
    devDependencies?: Record<string, { version: string } | string>;
    optionalDependencies?: Record<string, { version: string } | string>;
    packages?: Record<string, unknown>;
    snapshots?: Record<string, unknown>;
    overrides?: Record<string, string>;
  };
  const res: Resolution = { manager: "pnpm", lockfile: "pnpm-lock.yaml", direct: new Map(), versions: new Map(), local: new Set(), managerOverrides: new Map() };
  const root = doc.importers?.["."] ?? (doc as Record<string, Record<string, { version: string } | string>>);
  for (const group of ["dependencies", "devDependencies", "optionalDependencies"]) {
    const deps = (root as Record<string, Record<string, { version: string } | string>>)[group] ?? {};
    for (const [name, entry] of Object.entries(deps)) {
      const raw = typeof entry === "string" ? entry : entry.version;
      if (/^(link|file|workspace):/.test(raw)) {
        res.local.add(name);
        continue;
      }
      // aliases resolve to `name@version`
      // `1.2.3(peer@1)`, or an alias `real-name@1.2.3(peer@1)`
      const clean = cleanPnpmVersion(raw);
      const version = clean.lastIndexOf("@") > 0 ? clean.slice(clean.lastIndexOf("@") + 1) : clean;
      res.direct.set(name, version);
    }
  }
  for (const section of [doc.packages ?? {}, doc.snapshots ?? {}]) {
    for (const key of Object.keys(section)) {
      const split = splitPnpmKey(key);
      if (!split) continue;
      const [name, version] = split;
      if (/^(link|file):/.test(version)) {
        res.local.add(name);
        continue;
      }
      addVersion(res.versions, name, version);
    }
  }
  for (const [name, version] of res.direct) addVersion(res.versions, name, version);
  for (const [k, v] of Object.entries(doc.overrides ?? {})) res.managerOverrides.set(k, v);
  return res;
}

export function readNpm(text: string, lockfile = "package-lock.json"): Resolution {
  const doc = JSON.parse(text) as {
    packages?: Record<string, { version?: string; link?: boolean; resolved?: string; name?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string>; optionalDependencies?: Record<string, string> }>;
    dependencies?: Record<string, NpmV1Dep>;
  };
  const res: Resolution = { manager: "npm", lockfile, direct: new Map(), versions: new Map(), local: new Set(), managerOverrides: new Map() };
  if (doc.packages) {
    const root = doc.packages[""] ?? {};
    for (const [path, entry] of Object.entries(doc.packages)) {
      if (!path) continue;
      const name = entry.name ?? path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);
      if (!path.includes("node_modules/")) continue; // workspace folders
      if (entry.link) {
        res.local.add(name);
        continue;
      }
      if (entry.version) addVersion(res.versions, name, entry.version);
    }
    for (const group of [root.dependencies, root.devDependencies, root.optionalDependencies]) {
      for (const name of Object.keys(group ?? {})) {
        const top = doc.packages[`node_modules/${name}`];
        if (top?.link) res.local.add(name);
        else if (top?.version) res.direct.set(name, top.version);
      }
    }
  } else if (doc.dependencies) {
    const visit = (deps: Record<string, NpmV1Dep>, top: boolean) => {
      for (const [name, entry] of Object.entries(deps)) {
        if (entry.version?.startsWith("file:")) {
          res.local.add(name);
          continue;
        }
        addVersion(res.versions, name, entry.version);
        if (top) res.direct.set(name, entry.version);
        if (entry.dependencies) visit(entry.dependencies, false);
      }
    };
    visit(doc.dependencies, true);
  }
  return res;
}
type NpmV1Dep = { version: string; dependencies?: Record<string, NpmV1Dep> };

/** yarn.lock, classic (v1) or berry: descriptor blocks with a version line. */
export function readYarn(text: string, rootDeps: Record<string, string>): Resolution {
  const res: Resolution = { manager: "yarn", lockfile: "yarn.lock", direct: new Map(), versions: new Map(), local: new Set(), managerOverrides: new Map() };
  const descriptorVersion = new Map<string, string>();
  const lines = text.split("\n");
  let current: string[] = [];
  for (const line of lines) {
    if (!line || line.startsWith("#")) continue;
    if (!line.startsWith(" ")) {
      current = line
        .replace(/:$/, "")
        .split(/,\s*/)
        .map((d) => d.trim().replace(/^"|"$/g, ""))
        .filter((d) => d && d !== "__metadata");
      continue;
    }
    const m = line.match(/^\s+version:?\s+"?([^"\s]+)"?/);
    if (m && current.length) {
      const version = m[1] as string;
      for (const d of current) {
        const at = d.indexOf("@", 1);
        const name = at > 0 ? d.slice(0, at) : d;
        const range = at > 0 ? d.slice(at + 1) : "";
        if (/^(workspace|link|portal|file):/.test(range.replace(/^npm:/, ""))) {
          res.local.add(name);
          continue;
        }
        addVersion(res.versions, name, version);
        descriptorVersion.set(`${name}@${range.replace(/^npm:/, "")}`, version);
      }
      current = [];
    }
  }
  for (const [name, range] of Object.entries(rootDeps)) {
    const v = descriptorVersion.get(`${name}@${range.replace(/^npm:/, "")}`);
    if (v) res.direct.set(name, v);
    else if (/^(workspace|link|portal|file):/.test(range)) res.local.add(name);
  }
  return res;
}

/** bun.lock (text, JSONC): `packages: { "name": ["name@1.2.3", ...], "parent/name": [...] }`. */
export function readBun(text: string): Resolution {
  const doc = parseJsonc(text) as {
    workspaces?: Record<string, { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; optionalDependencies?: Record<string, string> }>;
    packages?: Record<string, [string, ...unknown[]]>;
    overrides?: Record<string, string>;
  };
  const res: Resolution = { manager: "bun", lockfile: "bun.lock", direct: new Map(), versions: new Map(), local: new Set(), managerOverrides: new Map() };
  const resolvedByKey = new Map<string, string>();
  for (const [key, entry] of Object.entries(doc.packages ?? {})) {
    const id = entry[0];
    const at = id.lastIndexOf("@");
    if (at <= 0) continue;
    const name = id.slice(0, at);
    const version = id.slice(at + 1);
    if (/^(workspace|link|file):/.test(version)) {
      res.local.add(name);
      continue;
    }
    addVersion(res.versions, name, version.replace(/^npm:/, ""));
    resolvedByKey.set(key, version);
  }
  const root = doc.workspaces?.[""] ?? {};
  for (const group of [root.dependencies, root.devDependencies, root.optionalDependencies]) {
    for (const name of Object.keys(group ?? {})) {
      const v = resolvedByKey.get(name);
      if (v) res.direct.set(name, v);
    }
  }
  for (const [k, v] of Object.entries(doc.overrides ?? {})) res.managerOverrides.set(k, v);
  return res;
}
