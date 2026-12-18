// `.next-to-putnami.json`: what `layout` did, read by the codemods and the
// generators so that they work on the moved files.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const STATE_FILE = ".next-to-putnami.json";

export type KitState = {
  project: string;
  /** e.g. `apps/shop` */
  projectDir: string;
  /** e.g. `apps/shop/src` */
  srcDir: string;
  /** `/api` when every route handler was under /api, else "". */
  apiPrefix: string;
  /** Old path → new path, for every moved file. */
  moves: Record<string, string>;
  /** Path aliases before the move (prefix → directory). */
  oldAliases: { prefix: string; target: string }[];
  /** Path aliases after the move. */
  newAliases: { prefix: string; target: string }[];
  /** The alias prefix the generated imports use, e.g. `@/`. */
  importPrefix: string;
};

export function readState(root: string): KitState | null {
  const path = join(root, STATE_FILE);
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as KitState) : null;
}

export function writeState(root: string, state: KitState) {
  writeFileSync(join(root, STATE_FILE), `${JSON.stringify(state, null, 2)}\n`);
}

/**
 * Where the kit's modules go and how code imports them. Without a layout
 * state, the repository itself is the project (codemods run in place).
 */
export function projectPaths(root: string, state: KitState | null, fallbackAliases: { prefix: string; target: string }[]) {
  if (state) {
    return { srcDir: state.srcDir, importPrefix: state.importPrefix, apiDir: `${state.srcDir}/api`, apiPrefix: state.apiPrefix };
  }
  const alias = fallbackAliases[0];
  const srcDir = alias ? alias.target.replace(/\/$/, "") : existsSync(join(root, "src")) ? "src" : "";
  return { srcDir, importPrefix: alias?.prefix ?? "@/", apiDir: srcDir ? `${srcDir}/api` : "api", apiPrefix: "/api" };
}
