// freeze-deps: carries the resolved versions of the old lockfile over to the
// package.json Bun installs from, so that the move to the Putnami workspace
// re-resolves nothing (phase A, F9 and F13: duplicated transitive versions
// froze a streamed answer at its first word).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { unifiedDiff } from "../core/edits";
import type { PackageJson } from "../core/repo";
import { readBun, readNpm, readPnpm, readYarn, type Resolution } from "./lockfiles";

export type FreezeResult = {
  resolution: Resolution | null;
  pinnedDirect: { name: string; from: string; to: string }[];
  overrides: Record<string, string>;
  notPinned: { name: string; reason: string }[];
  before: string;
  after: string;
  text: string;
};

const GROUPS = ["dependencies", "devDependencies", "optionalDependencies"] as const;

export function readResolution(root: string, pkg: PackageJson): Resolution | null {
  const at = (f: string) => join(root, f);
  if (existsSync(at("pnpm-lock.yaml"))) return readPnpm(readFileSync(at("pnpm-lock.yaml"), "utf8"));
  if (existsSync(at("package-lock.json"))) return readNpm(readFileSync(at("package-lock.json"), "utf8"));
  if (existsSync(at("npm-shrinkwrap.json"))) return readNpm(readFileSync(at("npm-shrinkwrap.json"), "utf8"), "npm-shrinkwrap.json");
  if (existsSync(at("yarn.lock"))) {
    const deps = Object.assign({}, ...GROUPS.map((g) => pkg[g] ?? {}));
    return readYarn(readFileSync(at("yarn.lock"), "utf8"), deps);
  }
  if (existsSync(at("bun.lock"))) return readBun(readFileSync(at("bun.lock"), "utf8"));
  return null;
}

export function freezeDeps(root: string, opts: { dryRun?: boolean } = {}): FreezeResult {
  const pkgPath = join(root, "package.json");
  const before = readFileSync(pkgPath, "utf8");
  const pkg = JSON.parse(before) as PackageJson;
  const resolution = readResolution(root, pkg);
  const notPinned: FreezeResult["notPinned"] = [];
  const pinnedDirect: FreezeResult["pinnedDirect"] = [];
  if (!resolution) {
    const text = "freeze-deps: no lockfile (pnpm-lock.yaml, package-lock.json, yarn.lock, bun.lock) found; nothing pinned.\nInstall once with the old package manager to get one, then run freeze-deps again.";
    return { resolution, pinnedDirect, overrides: {}, notPinned, before, after: before, text };
  }

  // 1. direct dependencies → exact versions
  for (const group of GROUPS) {
    const deps = pkg[group];
    if (!deps) continue;
    for (const [name, range] of Object.entries(deps)) {
      if (/^(workspace|link|file|portal):/.test(range) || resolution.local.has(name)) {
        notPinned.push({ name, reason: `local package (${range}): becomes a workspace project or stays a file dependency` });
        continue;
      }
      if (/^(git\+|git:|github:|https?:)|\//.test(range) && !range.startsWith("npm:")) {
        notPinned.push({ name, reason: `URL or git dependency (${range}): pin the commit by hand` });
        continue;
      }
      const version = resolution.direct.get(name);
      if (!version) {
        notPinned.push({ name, reason: `not in the lockfile's root importer (${range})` });
        continue;
      }
      const alias = range.match(/^npm:(.+)@[^@]*$/);
      const pinned = alias ? `npm:${alias[1]}@${version}` : version;
      if (pinned !== range) {
        deps[name] = pinned;
        pinnedDirect.push({ name, from: range, to: pinned });
      }
    }
  }

  // 2. overrides: every package resolved to a single version
  const overrides: Record<string, string> = {};
  const multi: string[] = [];
  for (const [name, versions] of [...resolution.versions.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (resolution.local.has(name)) continue;
    if (versions.size === 1) {
      const v = [...versions][0] as string;
      if (/^[0-9]/.test(v)) overrides[name] = v;
      else notPinned.push({ name, reason: `non-registry version ${v}` });
    } else {
      multi.push(name);
      notPinned.push({ name, reason: `${versions.size} versions in the tree (${[...versions].sort().join(", ")}): Bun's overrides are global, left to the ranges` });
    }
  }
  // the old manager's own overrides: keep the plain ones, report the selectors
  for (const [key, value] of resolution.managerOverrides) {
    if (/[>@]/.test(key.replace(/^@/, "")) || !/^[0-9]/.test(value)) {
      notPinned.push({ name: key, reason: `${resolution.manager} override with a selector or range (${key}: ${value}): port by hand` });
    } else {
      overrides[key] = value;
    }
  }
  const existing = pkg.overrides ?? {};
  for (const [k, v] of Object.entries(existing)) {
    if (overrides[k] && overrides[k] !== v) notPinned.push({ name: k, reason: `existing override ${v} kept over the lockfile's ${overrides[k]}` });
    overrides[k] = v as string;
  }
  pkg.overrides = Object.fromEntries(Object.entries(overrides).sort(([a], [b]) => a.localeCompare(b)));
  if (pkg.pnpm?.overrides) {
    delete pkg.pnpm.overrides;
    if (Object.keys(pkg.pnpm).length === 0) delete pkg.pnpm;
  }

  const indent = before.match(/^\{\n([ \t]+)"/)?.[1] ?? "  ";
  const after = `${JSON.stringify(pkg, null, indent)}\n`;
  if (!opts.dryRun && after !== before) writeFileSync(pkgPath, after);

  const lines: string[] = [];
  lines.push(`freeze-deps: read ${resolution.lockfile} (${resolution.manager}), ${resolution.versions.size} packages in the tree.`);
  lines.push(`  pinned ${pinnedDirect.length} direct dependencies to their resolved versions`);
  lines.push(`  wrote ${Object.keys(pkg.overrides).length} overrides (every package resolved to a single version)`);
  lines.push(`  ${multi.length} packages have several versions in the tree and are not pinned`);
  if (notPinned.length) {
    lines.push("", "Not pinned:");
    for (const n of notPinned) lines.push(`  - ${n.name}: ${n.reason}`);
  }
  lines.push(
    "",
    "Next: remove node_modules (and any bun.lock made before this freeze) before the first install;",
    "Bun's .bun store keeps the versions of an unpinned install. Keep the old lockfile until the oracle is green.",
  );
  if (opts.dryRun) lines.push("", "(dry run: package.json unchanged)", unifiedDiff("package.json", before, after));
  return { resolution, pinnedDirect, overrides: pkg.overrides, notPinned, before, after, text: lines.join("\n") };
}
